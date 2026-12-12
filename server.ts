import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const players = new Map<string, { id: string; x: number; y: number; z: number; heading: number; speed: number; region: string; outfitColor: string; inVehicle: boolean; vehicleKind?: string }>();

io.on('connection', (socket) => {
  console.log('Player connected:', socket.id);

  socket.on('player_update', (data) => {
    players.set(socket.id, { id: socket.id, ...data });
    socket.broadcast.emit('player_moved', { id: socket.id, ...data });
  });

  socket.on('disconnect', () => {
    players.delete(socket.id);
    io.emit('player_left', socket.id);
    console.log('Player disconnected:', socket.id);
  });
});

app.use(express.static(path.join(__dirname, 'dist')));

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
