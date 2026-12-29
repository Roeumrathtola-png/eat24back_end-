// Types for the variables read from .env (see .env.example).
// server.ts exits at startup if JWT_SECRET is missing, so it is typed as a string here.
declare global {
  namespace NodeJS {
    interface ProcessEnv {
      MONGODB_URI: string;
      JWT_SECRET: string;
      JWT_EXPIRES_IN?: string;
      SEED_PASSWORD?: string;
      ADMIN_SIGNUP_CODE?: string;
      PORT?: string;
    }
  }
}

export {};
