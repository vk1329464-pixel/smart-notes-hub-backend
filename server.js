const http = require('http');
const { Server } = require('socket.io');
const app = require('./src/app');
const { initSocket } = require('./src/services/notificationService');

const PORT = process.env.PORT || 5000;

const server = http.createServer(app);

// Socket.io setup
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || '*',
    methods: ['GET', 'POST'],
  },
});

initSocket(io);

server.listen(PORT, () => {
  console.log(`🚀 Smart Notes Hub server running on port ${PORT}`);
});
