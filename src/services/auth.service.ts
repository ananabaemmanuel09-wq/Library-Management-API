import bcrypt from 'bcrypt';
import type { PrismaClient } from '../generated/prisma/client.js';
import { signAuthToken } from '../middleware/auth.middleware.js';
import { AppError } from './appError.js';

const passwordRounds = 12;

export class AuthService {
  constructor(private readonly db: PrismaClient) {}

  async register(input: { name: string; email: string; password: string }) {
    const name = input.name.trim();
    const email = input.email.trim().toLowerCase();

    if (
      !name ||
      name.length > 191 ||
      !email ||
      email.length > 191 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      throw new AppError(400, 'A valid name and email are required');
    }
    if (input.password.length < 8 || Buffer.byteLength(input.password, 'utf8') > 72) {
      throw new AppError(400, 'Password must be 8 to 72 bytes long');
    }

    const password = await bcrypt.hash(input.password, passwordRounds);
    const user = await this.db.user.create({
      data: { name, email, password },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });

    return user;
  }

  async login(input: { email: string; password: string }) {
    const email = input.email.trim().toLowerCase();
    const user = await this.db.user.findUnique({ where: { email } });

    if (!user || !(await bcrypt.compare(input.password, user.password))) {
      throw new AppError(401, 'Invalid email or password');
    }

    return {
      token: signAuthToken({ id: user.id, role: user.role }),
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    };
  }
}
