export function context(forum: string, id: string, challenge: string, post: string): Buffer {
  if (typeof post !== "string" || typeof id !== "string" || typeof challenge !== "string") {
    throw new TypeError("Expected a string post, persona ID and challenge");
  }
  return Buffer.from(JSON.stringify(["gchat/post/v1", forum, id, challenge, post]));
}

export function checkForum(forum: string): void {
  if (typeof forum !== "string" || !forum.trim()) throw new TypeError("Forum identifier required");
}
