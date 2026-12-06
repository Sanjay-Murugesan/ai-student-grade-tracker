# AI Student Grade Tracker

AI Student Grade Tracker is a web-based student performance tracking system built using React, Spring Boot, MySQL, and AI prediction support. The system helps teachers manage students, assignments, submissions, grades, attendance, and performance insights. Students can view assignments, submit work, check grades, attendance, and AI-based performance predictions.
---



## Project Status

The project is currently in the online deployment and workflow improvement stage.

### Completed

- GitHub repository created and updated
- Earlier Railway backend/MySQL deployment configured; check its current billing and status before reuse
- Spring Boot backend running without crash
- Home endpoint added
- Health endpoint added
- Instructor login working
- Student login working
- Teacher dashboard working
- Student dashboard working
- Students page working and loading data
- Assignments page working and loading data
- Submissions page working and loading data
- Grades page working and loading data
- Add Grade workflow implemented
- Edit Grade and Delete Grade workflow code added
- Role-based restriction added
- Frontend connected with deployed backend API
- MySQL service optimized for low resource usage

### Pending

- Test Edit Grade and Delete Grade workflow fully
- Improve Attendance page with attendance percentage and low attendance warning
- Improve Course Analytics page with course-wise average, pass/fail count, and weak students
- Improve AI Insights page with rule-based student risk prediction
- Connect Submissions grading directly with Grades page
- Add demo data for presentation
- Improve UI design and responsiveness
- Deploy frontend online
- Deploy AI engine or add backend fallback AI
- Add final screenshots to README

---

## Deployment Guide

This setup targets free tiers for a small demo: Vercel Hobby for the frontend, Render Free for the Spring Boot and AI services, TiDB Cloud Starter for MySQL-compatible data, and Cloudflare R2 for uploaded files. Free-tier limits and terms can change; this is not an always-on production setup.

### 1. Create free data and file storage

- Create a TiDB Cloud Starter cluster and database. TiDB supports the MySQL protocol. Copy the JDBC connection details from the cluster's Connect page.
- Create a Cloudflare R2 bucket and an S3-compatible access key restricted to that bucket. R2's free allowance currently includes 10 GB-month of Standard storage with monthly request limits.
- Keep database and R2 credentials in provider environment settings, never in Git.

### 2. Deploy the backend (Render)

Create a Render Web Service from this repository using the Docker runtime:

- Root directory: `Ai-SGT/backend`
- Dockerfile path: `./Dockerfile`

Set these Render environment variables:

```text
SPRING_PROFILES_ACTIVE=prod
SPRING_DATASOURCE_URL=<JDBC_URL_FROM_TIDB>
DB_USERNAME=<TIDB_USERNAME>
DB_PASSWORD=<TIDB_PASSWORD>
AUTH_TOKEN_SECRET=<RANDOM_SECRET_AT_LEAST_32_CHARACTERS>
ML_API_URL=https://<RENDER_AI_SERVICE_URL>
APP_UPLOAD_STORAGE=r2
R2_ENDPOINT=https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com
R2_REGION=auto
R2_BUCKET=<R2_BUCKET_NAME>
R2_ACCESS_KEY=<R2_ACCESS_KEY_ID>
R2_SECRET_KEY=<R2_SECRET_ACCESS_KEY>
```

Spring Boot reads the platform's `PORT`. Generate `AUTH_TOKEN_SECRET` with a secure random generator; the application rejects the local development secret when the `prod` profile is active. The Render free filesystem is temporary, so assignment files must use R2 as shown.

### 3. Deploy the AI service (Render)

Create a second Render Web Service:

- Root directory: `Ai-SGT/ai-engine`
- Runtime: Python 3.11
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`

The `model.pkl` file and pinned dependencies in `requirements.txt` must be included in the repository.

### 4. Deploy the frontend (Vercel)

Import the repository into Vercel and set:

- Root directory: `Ai-SGT/frontend/student-tracker`
- Build command: `npm run build`
- Output directory: `build`
- Environment variable: `REACT_APP_API_BASE=https://<RENDER_BACKEND_URL>`

Redeploy after setting the environment variable; Create React App embeds it during the build.

### Free-tier limits

Render Free services spin down after 15 minutes without traffic and can take about a minute to wake. Render grants 750 free instance hours per workspace each calendar month; two active services use that allowance faster. TiDB Cloud Starter currently advertises 25 GiB row storage and 250 million request units free per organization, and R2 includes 10 GB-month Standard storage plus monthly operation limits. Monitor usage and avoid adding a payment method if you need a hard $0 limit; services may suspend when limits are reached.

This deployment is for a demo only. The existing login implementation does not securely hash passwords, so do not use real student accounts, passwords, or personal data until password hashing and a safe migration are implemented. Vercel Hobby is intended for personal, non-commercial projects.

### 5. Verify deployment

Test login, grades, assignment submission/file viewing, and AI predictions. If direct navigation or refreshing a frontend route returns 404, configure the hosting provider to rewrite app routes to `index.html`.

Provider details: [Render Free services](https://render.com/docs/free), [TiDB Cloud Starter](https://www.pingcap.com/tidb-cloud-starter/), [Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), and [Vercel Hobby](https://vercel.com/pricing).

---

## Main Purpose

The main purpose of this project is to help teachers and students track academic performance in a meaningful way.

The system does not only store marks. It helps answer important questions such as:

- How is each student performing?
- Which course is weak for a student?
- Which students are at academic risk?
- Is low attendance affecting performance?
- Which assignments are pending or poorly scored?
- What improvement suggestion can be given to the student?


Students belong to a department, year, semester, and section.
Instructors create assignments for a selected class and course.
Students can view only their own class assignments and their own grades.

---

## Core Workflow

```text
Course → Assignment → Submission → Grade → Attendance → Analytics → AI Prediction → AI Insights
