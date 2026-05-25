# GeoPramTech App

A production-ready dashboard for service operations and payment monitoring.

## Local development

1. Install dependencies in the frontend:
   - `cd frontend`
   - `npm install`
2. Create your local environment file:
   - `cp .env.example .env`
3. Start the UI:
   - `npm start`

## Deployment

### GitHub

1. Push the repository to GitHub.
2. Configure the frontend environment variables in Vercel.

### Vercel

Set the following environment variables in the Vercel project:

- `REACT_APP_API_URL`
- `REACT_APP_SOCKET_URL`

The provided `vercel.json` builds the app from the `frontend` directory and publishes the `build` output.

## Backend

The backend is located in the `backend` folder and expects a `.env` file with your database and payment credentials.
