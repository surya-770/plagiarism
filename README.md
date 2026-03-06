# AcademiGuard — Plagiarism & AI Content Detector

A web-based prototype for educators that analyzes student submissions to detect plagiarism and AI-generated content patterns.

## Features

- **Plagiarism Detection**: Compare two documents using n-gram similarity and longest common subsequence analysis
- **AI Content Detection**: Analyze text for AI-generated patterns using perplexity, burstiness, vocabulary richness, and sentence uniformity metrics
- **Side-by-Side Comparison**: Visual highlighting of matching passages between documents
- **Sentence-Level Analysis**: Color-coded sentence highlighting showing likely human vs. AI-written segments
- **Scan History**: Persistent tracking of all analyses with localStorage
- **Export Reports**: Download detailed analysis reports as text files
- **Drag & Drop Upload**: Easy file upload with .txt support
- **Responsive Design**: Works on desktop, tablet, and mobile

## Getting Started

### Option 1: Open Directly
Simply open `index.html` in a web browser.

### Option 2: Local Dev Server
```bash
npx -y serve .
```
Then visit `http://localhost:3000`

## Deployment

### GitHub Pages
1. Push this folder to a GitHub repository
2. Go to Settings → Pages → Source: Deploy from branch → main
3. Your site will be live at `https://<username>.github.io/<repo>`

### Vercel / Netlify
1. Push to GitHub
2. Connect the repo on [Vercel](https://vercel.com) or [Netlify](https://netlify.com)
3. Deploy as a static site (no build step needed)

## Tech Stack
- Vanilla HTML5 / CSS3 / JavaScript (ES6+)
- Google Fonts (Inter)
- No external dependencies
- All analysis runs client-side in the browser

## Note
This is a **prototype** using algorithmic heuristics. For production use, consider integrating specialized APIs (Turnitin, GPTZero, etc.) for higher accuracy.
