export interface EmitterData {
  status: "successful" | "failure" | "warning";
  message: string;
  details?: Record<string, any>;
  payload?: Record<string, any>;
}
