let notificationService = null;

const initSocket = (io) => {
  // Track connected users: userId -> socketId
  const onlineUsers = new Map();

  io.on('connection', (socket) => {
    console.log(`Socket connected: ${socket.id}`);

    // Authenticate and register user
    socket.on('authenticate', (userId) => {
      if (userId) {
        onlineUsers.set(userId, socket.id);
        socket.join(`user:${userId}`);
        console.log(`User ${userId} authenticated on socket ${socket.id}`);
      }
    });

    // Join note room for live comment updates
    socket.on('join_note', (noteId) => {
      socket.join(`note:${noteId}`);
    });

    socket.on('leave_note', (noteId) => {
      socket.leave(`note:${noteId}`);
    });

    socket.on('disconnect', () => {
      // Remove user from online map
      for (const [userId, sid] of onlineUsers.entries()) {
        if (sid === socket.id) {
          onlineUsers.delete(userId);
          break;
        }
      }
      console.log(`Socket disconnected: ${socket.id}`);
    });
  });

  notificationService = {
    // Send notification to a specific user
    emitNotification: (userId, data) => {
      io.to(`user:${userId}`).emit('notification', {
        ...data,
        timestamp: new Date().toISOString(),
      });
    },

    // Broadcast note update to everyone viewing that note
    emitNoteUpdate: (noteId, note) => {
      io.to(`note:${noteId}`).emit('note_updated', { note });
    },

    // Broadcast new comment to note room
    emitNewComment: (noteId, comment) => {
      io.to(`note:${noteId}`).emit('new_comment', { comment });
    },

    isOnline: (userId) => onlineUsers.has(userId),
  };
};

const getNotificationService = () => notificationService;

module.exports = { initSocket, getNotificationService };
