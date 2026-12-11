# POCO-LINK — URL Shortener & QR Code Generator

POCO-LINK is a full-stack web application for creating short links, generating QR codes, managing user accounts and saved links, and automatically purging expired guest URLs and QR codes on a daily schedule.

## Live Deployment

* **Frontend (Vercel):** https://poco-link-url-qr-generator-six.vercel.app
* **Backend API (Render):** https://poco-link-url-qr-generator.onrender.com

## Tech Stack

* **Frontend:** React, Vite, HTML5/CSS3
* **Backend:** Java, Spring Boot, Spring Security (Stateless JWT), Spring Data JPA
* **Databases & Caching:** TiDB (MySQL-compatible relational store), MongoDB, Redis
* **Scheduled Maintenance:** Upstash QStash (daily cron trigger at 2:00 AM IST)
* **Hosting:** Vercel (frontend) and Render (backend)

## Key Features

* **Short Link Creation & Redirection:** Shorten long URLs and resolve short codes (`/{shortCode}`) quickly.
* **QR Code Generation & Lookup:** Generate QR codes for URLs and fetch/scan QR images or short-URL-linked QR codes.
* **Authentication & Protected Routes:** Stateless JWT authentication for user accounts, profile access, and authenticated QR/link actions, paired with configurable CORS origin allowlisting.
* **Automated Guest Cleanup:** Protected internal maintenance endpoint (`/internal/purge-expired`) triggered daily via Upstash QStash using a constant-time verified `X-Cleanup-Token` header to clean up expired guest URLs and QR codes.

## Environment Variables

### Backend (Render / Spring Boot)

Configure these values in your deployment environment (avoid committing real secrets to Git):

| Variable | Description |
| :--- | :--- |
| `CORS_ALLOWED_ORIGINS` | Comma-separated list of allowed frontend origins (e.g., `http://localhost:5173,https://poco-link-url-qr-generator-six.vercel.app`) |
| `APP_CLEANUP_CRON_TOKEN` | Secret token required in the `X-Cleanup-Token` header for `POST /internal/purge-expired` |
| `JWT_SECRET` / Auth Config | Signing key and token settings for stateless JWT authentication |
| Database / Redis Config | Connection strings/credentials for TiDB, MongoDB, and Redis |

### Frontend (Vercel / Vite)

| Variable | Description |
| :--- | :--- |
| `VITE_API_BASE_URL` | Base URL of the backend API (e.g., `https://poco-link-url-qr-generator.onrender.com`) |

## Running Locally

### 1. Backend (Spring Boot)

1. Configure your local database (TiDB/MySQL, MongoDB, Redis) and environment variables.
2. Run the Spring Boot application using Maven or Gradle from the backend directory:
   ```bash
   ./mvnw spring-boot:run
   ```

### 2. Frontend (React + Vite)

1. Navigate to the frontend directory:
   ```bash
   cd URL_Shortener_Service_Frontend_POCO
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```

## Scheduled Cleanup via Upstash QStash

* **Target URL:** `https://poco-link-url-qr-generator.onrender.com/internal/purge-expired`
* **HTTP Method:** `POST`
* **Schedule:** Daily at 2:00 AM IST (`0 2 * * *` in `Asia/Kolkata`)
* **Forwarded Auth Header:** `Upstash-Forward-X-Cleanup-Token` set to the same value as `APP_CLEANUP_CRON_TOKEN` (QStash forwards `X-Cleanup-Token` to the Spring Boot endpoint).

## License

This project is licensed under the [MIT License](LICENSE).
