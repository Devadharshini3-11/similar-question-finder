# Similar Question Finder with Auto-Tagging (Option B)

An AI-powered web application that finds semantically similar study questions and automatically categorizes them into subjects. The solution operates **100% locally**, running on an open-source natural language processing stack inside a Node.js backend. No external paid AI APIs (such as OpenAI, Gemini, or Claude) are used.

## Key Features

1. **Mandatory Authentication**: Secure signup and login powered by JWT (JSON Web Tokens) and password hashing with `bcryptjs`.
2. **AI-Powered Auto-Tagging**: Real-time category recommendation as you type, using a local Naive Bayes Classifier.
3. **Semantic Similar Question Finder**: Search and query for semantically related questions using a custom TF-IDF (Term Frequency-Inverse Document Frequency) Vector Space and Cosine Similarity.
4. **Interactive Dashboard**: Sleek, high-performance, glassmorphic Single Page Application (SPA) styled with custom HSL dark-mode CSS variables and micro-animations.
5. **No DB Setup Required**: Uses Node's native built-in `node:sqlite` database for instant migration and zero native compilation headaches on Windows.
6. **Seed Data**: Pre-seeded on first run with 16 diverse academic questions across Mathematics, Computer Science, Physics, and Chemistry for immediate testing.

---

## Technology Stack

* **Frontend**: Vanilla HTML5, Vanilla CSS3 (Glassmorphism, custom scrollbars, glowing backdrops, transition effects), Vanilla Javascript (SPA Architecture, custom debouncing).
* **Backend**: Node.js (Express API Framework).
* **Database**: SQLite (Node's built-in `node:sqlite` module).
* **AI/ML Engine**: `natural` NLP library (utilizing `PorterStemmer` for stemming and `WordTokenizer` for tokenization) combined with custom vector calculations for Cosine Similarity.
* **Security**: `jsonwebtoken` (JWT) for session management, `bcryptjs` for secure password hashing.

---

## Local Setup Instructions

We have provided both an **automated PowerShell setup script** (great for Windows machines without Node.js globally installed) and standard manual commands.

### Option 1: Automated Windows Setup (Recommended)

1. Open **PowerShell** in the project directory:
   ```powershell
   cd C:\Users\Devadharshini\.gemini\antigravity\scratch\similar-question-finder
   ```
2. Run the environment setup script to download a portable Node.js v22 runtime and install all dependencies:
   ```powershell
   ./node-setup.ps1
   ```
3. Start the application:
   ```powershell
   ./start.ps1
   ```
4. Open your browser and navigate to: **`http://localhost:3000`**

### Option 2: Standard Manual Setup

If you already have Node.js (v22.0.0 or higher) installed globally on your machine:

1. Install project dependencies:
   ```bash
   npm install
   ```
2. Start the Express server:
   ```bash
   npm start
   ```
3. Open your browser and navigate to: **`http://localhost:3000`**

---

## AI/ML Implementation Details

The core AI/ML functionality runs entirely on your local CPU inside the Node.js process:

### 1. Text Classification & Auto-Tagging
* **Model**: Naive Bayes Classifier (`natural.BayesClassifier`).
* **Workflow**: 
  1. During startup, the backend queries all existing questions and tags from the SQLite database.
  2. The text is tokenized, stripped of capitalization, and stemmed using the **Porter Stemmer** algorithm (e.g. converting "solving", "solves", and "solved" to their root stem "solv").
  3. The Naive Bayes model is trained on these document-class pairs.
  4. When you type in the "Add Question" input, a debounced API request fires. The model calculates the class probabilities and returns the top predicted tag with a normalized confidence ratio.
  5. The UI shows this as a glowing badge that you can click to apply instantly.

### 2. Semantic Question Matching
* **Model**: TF-IDF (Term Frequency-Inverse Document Frequency) Vector Space + **Cosine Similarity**.
* **Workflow**:
  1. When you search or select a question to find matches, the system treats all database questions + your query as the document corpus.
  2. It computes the **Document Frequency (DF)** for every word stem in the corpus.
  3. For each document, it generates a high-dimensional vector of **TF-IDF weights**, representing how important each term is to that specific question relative to the whole database.
  4. It computes the mathematical **Cosine Similarity** between the query vector $A$ and each question vector $B$:
     $$\text{Cosine Similarity} = \frac{A \cdot B}{\|A\| \|B\|}$$
  5. By taking the dot product of the normalized vectors, we get a score from $0.0$ (no matching words) to $1.0$ (perfect semantic match).
  6. The system filters out negligible matches ($<1\%$) and returns the top 5 sorted matches. Stemming ensures that search queries like "eigenvalues" match questions containing "eigenvalue" or "eigenvector".

---

## Cloud Deployment Guidelines

To submit your deployed application link, you can easily host this project on free-tier cloud hosting providers.

### Hosting on Render or Railway (Unified Server)
Since the Express backend serves the static HTML/CSS/JS files, you only need to deploy **one single application service**:

1. Create a public repository on GitHub and push the project files.
2. Sign in to [Render](https://render.com/) or [Railway](https://railway.app/).
3. Connect your GitHub repository.
4. Set the following configuration parameters:
   * **Runtime / Environment**: `Node`
   * **Build Command**: `npm install`
   * **Start Command**: `npm start`
5. Click **Deploy**. The platform will deploy your application and provide a public URL (e.g., `https://q-finder.onrender.com`).

*Note for SQLite persistence: On Render or Railway, the SQLite database (`database.db`) will be created in the local container directory. If the container restarts, the database resets. For production persistence, you can attach a free **Persistent Volume** on Render or Railway and mount it to `/data`, then change the database path in `server.js` to `/data/database.db`.*
