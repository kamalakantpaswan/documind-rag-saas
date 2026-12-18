# DocuMind AI — Chat with PDF (RAG SaaS)

A full-stack **AI-Powered SaaS platform** that enables users to upload dense PDF documents and interactively query them with **context-grounded, page-cited answers** powered by **LangChain**, **Google Gemini API**, and **MongoDB Atlas Vector Search**.

## Tech Stack
- **Frontend:** React, Vite, Tailwind CSS, Lucide Icons, React Markdown
- **Backend:** Node.js, Express, Multer, JWT Authentication, Helmet, Rate Limiting
- **AI / RAG:** LangChain (`@langchain/core`, `@langchain/textsplitters`, `@langchain/google-genai`, `@langchain/mongodb`), Gemini API (`gemini-3.5-flash-lite` & `gemini-embedding-001`)
- **Database & Vector Store:** MongoDB Atlas Vector Search (`document_chunks`), MongoDB GridFS (`pdf_files`), Users & Persistent Chat History

## Key SaaS & Engineering Features
- **Tenant-Isolated Vector Retrieval:** Every PDF chunk stores `userId` and `documentId` metadata; MongoDB Atlas `$vectorSearch` applies strict `preFilter` isolation so users only query their own documents.
- **Page-Accurate Citations & Jump-to-Page Viewer:** `pdf-parse` extracts text page-by-page; clicking any citation badge jumps the side-by-side authenticated PDF preview directly to that page.
- **Stateless Production PDF Storage:** Raw PDFs are stored in MongoDB GridFS so PDF previews work reliably across stateless deployments (e.g., Render free tier restarts).
- **SaaS Quotas & Demo Mode:** JWT auth + one-click **Recruiter Demo Login**, Free vs Pro plan limits (documents & daily AI queries), and a one-click **Sample Whitepaper PDF** generator.

---

## Local Development Setup

### 1. Prerequisites
- Node.js 20+
- A free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas/register) M0 cluster
- A free [Google AI Studio Gemini API Key](https://aistudio.google.com/apikey)

### 2. Configure MongoDB Atlas Vector Search Index
In MongoDB Atlas -> your cluster -> **Atlas Search** -> **Create Search Index** -> **JSON Editor**:
- Database: `documind_rag`
- Collection: `document_chunks`
- Index Name: `vector_index`

```json
{
  "fields": [
    {
      "type": "vector",
      "path": "embedding",
      "numDimensions": 3072,
      "similarity": "cosine"
    },
    {
      "type": "filter",
      "path": "userId"
    },
    {
      "type": "filter",
      "path": "documentId"
    }
  ]
}
```
*(Note: The server also attempts to create this index automatically on first document upload if your Atlas user has Search Index permissions.)*

### 3. Configure Environment Variables
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Fill in `MONGODB_URI`, `GEMINI_API_KEY`, and `JWT_SECRET` inside `server/.env`.

### 4. Run Locally
```bash
# Terminal 1 — Backend
cd server
npm install
npm run dev

# Terminal 2 — Frontend
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

---

## Free Production Deployment (Vercel + Render + MongoDB Atlas)

1. **Push to GitHub:** Create a new GitHub repository and push this project.
2. **Deploy Backend on Render:**
   - Create a **New Web Service** (or **Blueprint** using `render.yaml`) connected to your GitHub repo.
   - Root Directory: `server`
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Add env vars from `server/.env.example` (`MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET`, and temporarily set `CLIENT_URL=http://localhost:5173`).
   - Verify health check at `https://<your-render-service>.onrender.com/api/health`.
3. **Deploy Frontend on Vercel:**
   - Import the same GitHub repo in Vercel.
   - Root Directory: `client`
   - Framework Preset: `Vite`
   - Add Environment Variable: `VITE_API_URL=https://<your-render-service>.onrender.com/api`
   - Deploy!
4. **Connect CORS:**
   - Copy your Vercel URL (e.g. `https://documind-ai.vercel.app`) and update `CLIENT_URL` in Render's Environment Variables to match it (comma-separate if you want both localhost and Vercel allowed).
