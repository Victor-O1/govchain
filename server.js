const { createServer } = require('http');
const { parse }        = require('url');
const next             = require('next');
const { Server }       = require('socket.io');

const dev    = process.env.NODE_ENV !== 'production';
const app    = next({ dev });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res, parse(req.url, true));
  });

  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });
  global._io = io;

  io.on('connection', (socket) => {
    socket.on('JOIN_ROOM', ({ role, userId }) => {
      if (role)   socket.join(role);
      if (userId) socket.join(userId);
    });
  });

  const PORT = process.env.PORT || 3000;
  httpServer.listen(PORT, () => {
    console.log(`\n🏛️  GovChain running on http://localhost:${PORT}\n`);
  });
});
