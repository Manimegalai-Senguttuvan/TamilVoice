export interface User {
  id: string;
  name: string;
  email: string;
  role: "admin" | "user" | "guest";
}

export interface Command {
  id: string;
  text: string;
  response: string;
  timestamp: Date;
  success: boolean;
}

export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  faceVerified: boolean;
  voiceVerified: boolean;
}