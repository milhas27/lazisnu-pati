export type LoginActionState = {
  kind: "idle" | "error" | "success";
  message: string;
};
