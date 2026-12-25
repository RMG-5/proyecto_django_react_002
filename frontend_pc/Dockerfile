FROM node:22-alpine
ENV NODE_ENV=development
WORKDIR /app
COPY package*.json* ./
RUN if [ -f package.json ]; then npm install --legacy-peer-deps; fi
COPY . .
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
