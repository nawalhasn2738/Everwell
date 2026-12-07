export function createDocumentService(repositories) {
  return {
    async create(user, input) {
      if (!['admin', 'analyst'].includes(user.role)) {
        throw Object.assign(new Error('Permission denied'), { status: 403 });
      }
      if (typeof input.title !== 'string' || !input.title.trim() || input.title.trim().length > 200
        || typeof input.content !== 'string' || input.content.length > 50000) {
        throw Object.assign(new Error('Title is required (max 200 characters); content max 50,000 characters.'), { status: 400 });
      }
      return repositories.documents.create(user.company_id, user.id, input.title.trim(), input.content);
    },
  };
}
