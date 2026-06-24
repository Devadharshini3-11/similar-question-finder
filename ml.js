const natural = require('natural');

const tokenizer = new natural.WordTokenizer();
const stemmer = natural.PorterStemmer;

// Tokenize, stem, and clean text
function getStems(text) {
    if (!text) return [];
    const tokens = tokenizer.tokenize(text.toLowerCase()) || [];
    return tokens.map(token => stemmer.stem(token));
}

// ----------------------------------------------------
// 1. Text Classification (Auto-Tagging)
// ----------------------------------------------------
let classifier = null;
let trainedCategories = new Set();

/**
 * Trains the Naive Bayes Classifier on the provided questions.
 * @param {Array<{text: string, category: string}>} questions 
 */
function trainClassifier(questions) {
    if (!questions || questions.length === 0) {
        classifier = null;
        trainedCategories.clear();
        return;
    }

    // Extract unique categories
    const categories = [...new Set(questions.map(q => q.category).filter(Boolean))];
    trainedCategories = new Set(categories);

    // Naive Bayes classifier requires at least 2 distinct categories to train
    if (categories.length < 2) {
        classifier = null; // We'll handle this fallback in predictCategory
        return;
    }

    try {
        const newClassifier = new natural.BayesClassifier();
        questions.forEach(q => {
            if (q.text && q.category) {
                newClassifier.addDocument(q.text, q.category);
            }
        });
        newClassifier.train();
        classifier = newClassifier;
    } catch (err) {
        console.error("Error training classifier:", err);
        classifier = null;
    }
}

/**
 * Predicts the category for a given question.
 * @param {string} text 
 * @returns {{category: string|null, confidence: number, classifications: Array<{label: string, confidence: number}>}}
 */
function predictCategory(text) {
    if (!text || text.trim() === '') {
        return { category: null, confidence: 0, classifications: [] };
    }

    // Fallback 1: No categories trained yet
    if (trainedCategories.size === 0) {
        return { category: null, confidence: 0, classifications: [] };
    }

    // Fallback 2: Only 1 category exists in the system
    if (trainedCategories.size === 1) {
        const singleCategory = [...trainedCategories][0];
        return {
            category: singleCategory,
            confidence: 1.0,
            classifications: [{ label: singleCategory, confidence: 1.0 }]
        };
    }

    // Standard case: 2+ categories trained
    if (!classifier) {
        return { category: null, confidence: 0, classifications: [] };
    }

    try {
        const classifications = classifier.getClassifications(text);
        
        // natural.js returns raw probabilities/scores. Let's sort them descending.
        classifications.sort((a, b) => b.value - a.value);

        if (classifications.length === 0) {
            return { category: null, confidence: 0, classifications: [] };
        }

        // Normalize scores to a percentage (softmax-like or sum normalization)
        // Since Bayes outputs raw log-likelihoods or small numbers, sum normalization
        // works well for presentation. Let's make sure it handles zero/small values.
        const totalValue = classifications.reduce((sum, c) => sum + c.value, 0);
        
        const results = classifications.map(c => ({
            label: c.label,
            confidence: totalValue > 0 ? (c.value / totalValue) : 0
        }));

        return {
            category: classifications[0].label,
            confidence: results[0].confidence,
            classifications: results
        };
    } catch (err) {
        console.error("Error predicting category:", err);
        return { category: null, confidence: 0, classifications: [] };
    }
}

// ----------------------------------------------------
// 2. Similar Question Finder (TF-IDF Cosine Similarity)
// ----------------------------------------------------

/**
 * Finds similar questions using TF-IDF Cosine Similarity
 * @param {string} queryText - The text to search for
 * @param {Array<{id: number, text: string}>} allQuestions - All questions in database
 * @param {number} limit - Max results
 * @param {number} excludeId - Question ID to exclude (e.g. searching similar questions for a specific question)
 * @returns {Array<{question: object, score: number}>}
 */
function findSimilarQuestions(queryText, allQuestions, limit = 5, excludeId = null) {
    if (!queryText || !allQuestions || allQuestions.length === 0) {
        return [];
    }

    const queryStems = getStems(queryText);
    if (queryStems.length === 0) return [];

    // Filter out the question itself if we are searching similar questions for a specific question
    const targetQuestions = excludeId 
        ? allQuestions.filter(q => q.id !== excludeId)
        : allQuestions;

    if (targetQuestions.length === 0) return [];

    // Pre-tokenize and stem all candidate questions
    const docs = targetQuestions.map(q => ({
        id: q.id,
        stems: getStems(q.text),
        original: q
    }));

    // Combine stems to compute document frequencies (DF)
    const allDocsStems = docs.map(d => d.stems).concat([queryStems]);
    
    const df = {};
    const vocab = new Set();
    
    allDocsStems.forEach(stems => {
        const uniqueStems = new Set(stems);
        uniqueStems.forEach(stem => {
            vocab.add(stem);
            df[stem] = (df[stem] || 0) + 1;
        });
    });

    const N = allDocsStems.length;
    const idf = {};
    vocab.forEach(stem => {
        // Standard log IDF formula with smoothing to avoid divide by zero
        idf[stem] = Math.log(N / (df[stem] || 1)) + 1;
    });

    // Helper to compute the TF-IDF vector of a document
    function getTfidfVector(stems) {
        const tf = {};
        stems.forEach(stem => {
            tf[stem] = (tf[stem] || 0) + 1;
        });
        
        const vector = {};
        Object.keys(tf).forEach(stem => {
            if (idf[stem]) {
                vector[stem] = tf[stem] * idf[stem];
            }
        });
        return vector;
    }

    const queryVector = getTfidfVector(queryStems);

    // Compute magnitude of query vector
    let queryMag = 0;
    Object.values(queryVector).forEach(val => { queryMag += val * val; });
    queryMag = Math.sqrt(queryMag);

    if (queryMag === 0) return [];

    // Compute Cosine Similarity for each document
    const results = docs.map(doc => {
        const docVector = getTfidfVector(doc.stems);
        
        let dotProduct = 0;
        Object.keys(queryVector).forEach(stem => {
            if (docVector[stem]) {
                dotProduct += queryVector[stem] * docVector[stem];
            }
        });

        let docMag = 0;
        Object.values(docVector).forEach(val => { docMag += val * val; });
        docMag = Math.sqrt(docMag);

        let similarity = 0;
        if (queryMag > 0 && docMag > 0) {
            similarity = dotProduct / (queryMag * docMag);
        }

        return {
            question: doc.original,
            score: similarity // Value between 0 and 1
        };
    });

    // Filter out items with 0 similarity, sort descending, and limit
    return results
        .filter(r => r.score > 0.01) // Filter out noise / low similarity matches
        .sort((a, b) => b.score - a.score)
        .slice(0, limit);
}

module.exports = {
    trainClassifier,
    predictCategory,
    findSimilarQuestions
};
