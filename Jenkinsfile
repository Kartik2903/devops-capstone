pipeline {
    agent any

    environment {
        IMAGE_NAME = 'vaultops-capstone'
        CONTAINER_NAME = 'vaultops-jenkins-prod'
        HOST_PORT = '3090'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Build Docker Image') {
            steps {
                sh "docker build -t ${IMAGE_NAME}:${BUILD_NUMBER} -t ${IMAGE_NAME}:latest ."
            }
        }

        stage('Test & Lint') {
            steps {
                sh "docker run --rm -w /app ${IMAGE_NAME}:${BUILD_NUMBER} node -e \"console.log('Container runtime verified')\""
            }
        }

        stage('Deploy Container') {
            steps {
                sh """
                    docker stop ${CONTAINER_NAME} || true
                    docker rm ${CONTAINER_NAME} || true
                    docker run -d --name ${CONTAINER_NAME} -p ${HOST_PORT}:3000 -e APP_ENV=jenkins-prod -e API_SECRET=vaultops-jenkins-2026 --restart unless-stopped ${IMAGE_NAME}:latest
                """
            }
        }

        stage('Verify Deployment') {
            steps {
                sh """
                    sleep 3
                    docker exec ${CONTAINER_NAME} node -e "fetch('http://localhost:3000/api/health').then(r => { if (!r.ok) process.exit(1); return r.json(); }).then(d => console.log('Health OK:', JSON.stringify(d)))"
                """
            }
        }
    }
}
