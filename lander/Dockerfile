# Coolify: Build Pack = Dockerfile. O jogo fica em bigvox.com.br/lander
FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
ENV BASE=/lander/
RUN npm run build
ENV PORT=3000
EXPOSE 3000
CMD ["node", "servidor/producao.js"]
