import bcrypt from "bcryptjs";

// TDD Section 4.1 says bcrypt. If the login owner switches to Better Auth's own
// credential storage, only these two functions (and the user-creation code) must change.
export const hashPassword = (plain: string) => bcrypt.hash(plain, 10);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);
