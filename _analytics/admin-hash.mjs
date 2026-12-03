// Keep verification within the Workers free-plan CPU budget. Use a random admin password.
export const adminHashIterations = 20000;
export const adminHashVersion = "pbkdf2-sha256-20000";
