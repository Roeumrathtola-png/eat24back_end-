// Creates or updates the test admin, staff, and customer accounts.
// Sign-up can also make staff and admin accounts (admin needs ADMIN_SIGNUP_CODE), but this script sets up the test accounts.
// Run it from your project folder: npm run seed:users
import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { User } from '../models/User.js';

const password = process.env.SEED_PASSWORD;
if (!password || password.length < 8) {
  console.error('Add SEED_PASSWORD (8 characters or more) to .env first.');
  process.exit(1);
}
// Same rule as sign-up: bcrypt reads only the first 72 bytes
if (Buffer.byteLength(password) > 72) {
  console.error('SEED_PASSWORD is too long. Use at most 72 bytes.');
  process.exit(1);
}

if (!process.env.MONGODB_URI) {
  console.error('MONGODB_URI is missing. Copy .env.example to .env first.');
  process.exit(1);
}

await mongoose.connect(process.env.MONGODB_URI);
const passwordHash = await bcrypt.hash(password, 12);

for (const role of ['admin', 'staff', 'customer']) {
  await User.findOneAndUpdate(
    { email: `${role}@brutaleats.test` },
    { name: `Test ${role}`, role, passwordHash },
    { upsert: true }, // create the user if it is not there
  );
  console.log(`${role}: ${role}@brutaleats.test`);
}

await mongoose.disconnect();
