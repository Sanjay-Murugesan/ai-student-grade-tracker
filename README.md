# AI Student Grade Tracker

AI Student Grade Tracker is a web-based student performance tracking system built using React, Spring Boot, MySQL, and AI prediction support. The system helps teachers manage students, assignments, submissions, grades, attendance, and performance insights. Students can view assignments, submit work, check grades, attendance, and AI-based performance predictions.
---



## Project Status

The project is currently in the online deployment and workflow improvement stage.

### Completed

- GitHub repository created and updated
- Backend deployed successfully on Railway
- MySQL database deployed successfully on Railway
- Backend connected with Railway MySQL
- Railway datasource configuration fixed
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

The recommended setup is Railway for MySQL and the Spring Boot backend, Render for the FastAPI AI service, and Vercel for the React frontend. The project status above says Railway already hosts the backend and database; verify those services before creating duplicates.

### 1. MySQL and Spring Boot backend (Railway)

For the backend service, set the root directory to `Ai-SGT/backend`, use Java 17, and configure:

- Build command: `./mvnw clean package -DskipTests`
- Start command: `java -jar target/backend-0.0.1-SNAPSHOT.jar`

Add these variables in the Railway service settings. Use Railway's private MySQL host and credentials; do not put real credentials in Git:

```text
SPRING_DATASOURCE_URL=jdbc:mysql://<MYSQL_HOST>:<MYSQL_PORT>/<MYSQL_DATABASE>?useSSL=false&serverTimezone=UTC&allowPublicKeyRetrieval=true
DB_USERNAME=<MYSQL_USERNAME>
DB_PASSWORD=<MYSQL_PASSWORD>
ML_API_URL=https://<PUBLIC_AI_SERVICE_URL>
```

Configure Spring Boot to use Railway's assigned port by setting `server.port=${PORT:8080}` in `backend/src/main/resources/application.properties`. Set `APP_UPLOAD_DIR` to a mounted persistent volume path for assignment uploads. Without persistent storage, uploaded files may be lost when the service restarts or redeploys.

### 2. FastAPI AI service (Render)

Create a Render Web Service from the same GitHub repository and set its root directory to `Ai-SGT/ai-engine`. The `model.pkl` file must be present in that directory. This folder currently needs a `requirements.txt`; include FastAPI, Uvicorn, NumPy, Joblib, and the same scikit-learn version used to create `model.pkl`.

- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`

After deployment, set the Railway backend's `ML_API_URL` to the AI service's public base URL and redeploy the backend.

### 3. React frontend (Vercel)

Import the repository into Vercel and set:

- Root directory: `Ai-SGT/frontend/student-tracker`
- Build command: `npm run build`
- Output directory: `build`
- Environment variable: `REACT_APP_API_BASE=https://<PUBLIC_BACKEND_URL>`

Redeploy after setting the environment variable; Create React App embeds it during the build.

### 4. Verify deployment

Open the frontend URL and test login, grades, assignment submission/file viewing, and AI predictions. If direct navigation or refreshing a frontend route returns 404, configure the hosting provider to rewrite app routes to `index.html`.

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
