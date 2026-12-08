import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import { connectDB } from './config/db.js';
import webhookRoutes from './routes/webhookRoutes.js';
import authRoutes from './routes/authRoutes.js';

const app = express();

app.use(cors());
// Bulk uploads send every login of a school in one request (the default limit is 100 KB).
app.use('/auth/webhook', express.json({ limit: '10mb' }));
app.use(express.json());
app.use(cookieParser());

app.get('/health', (req, res) => res.json({ ok: true }));

app.use('/auth/webhook', webhookRoutes);
app.use('/auth', authRoutes);
app.use('/', (req, res) => res.json({ ok: true }));
const port = Number(process.env.PORT || 3000);

await connectDB(process.env.MONGODB_URI);

app.listen(port, () => {
  // eslint-disable-next-line no-console
  console.log(`Auth middleware service listening on http://localhost:${port}`);
});
