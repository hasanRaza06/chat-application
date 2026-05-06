# chat-application

A full-stack app starter for:

- live signup/login with session-based auth
- one-to-one and group chat over WebSockets
- one-to-one audio/video calling with WebRTC
- group calls with screen sharing
- admin-managed groups
- file sharing inside chats
- persistent message and call history in MongoDB

## Tech

- React + Vite
- Node.js + Express
- Socket.IO
- WebRTC for media and screen sharing
- MongoDB + Mongoose
- Multer uploads for shared files

## Run locally

1. Install dependencies:

```bash
npm install
```

2. Create environment files:

- `server/.env`
- `client/.env`

3. Recommended values:

```bash
# server/.env
PORT=4000
SERVER_URL=http://localhost:4000
CLIENT_URL=http://localhost:5173
SESSION_SECRET=replace-me
ADMIN_EMAIL=admin@example.com
MONGODB_URI=mongodb://127.0.0.1:27017/pulsemeet
MONGODB_DB_NAME=pulsemeet
MAX_UPLOAD_SIZE=10485760
```

```bash
# client/.env
VITE_API_URL=http://localhost:4000/api
VITE_SOCKET_URL=http://localhost:4000
```

4. Start both apps:

```bash
npm run dev
```

## Notes

- Sessions are stored in MongoDB through `connect-mongo`.
- Messages, groups, users, and call history are persisted in MongoDB.
- Uploaded files are stored locally in `server/uploads`; move these to S3, Cloudinary, or similar for production.
- WebRTC group calling currently uses a mesh topology, which is good for small groups. For larger rooms, add an SFU such as mediasoup or LiveKit.
