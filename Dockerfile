FROM node:20-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm ci --pass-with-no-test

# Copy the rest of the application
COPY . .

# Expose port
EXPOSE 3000

# Start server
CMD ["node", "app.js"]
