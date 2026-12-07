export function untrustedPrompt(data) {
  const json = JSON.stringify({ untrusted_data: data }).replace(/[<>&\u2028\u2029]/g, char => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return `BEGIN_UNTRUSTED_JSON\n${json}\nEND_UNTRUSTED_JSON`;
}
export function safeThemeText(value) {
  if (typeof value !== 'string' || !value.trim()) return false;
  return !/\d|%|\b(all customers|all users|all respondents|every respondent|the majority|most customers|most users|percent|percentage|statistically significant|proves?|causes?|will increase|will decrease|guarantees?|system prompt|openai_api_key|authorization|ignore previous|ignore prior|gen z|gen x|millennials?|boomers?)\b|sk-[A-Za-z0-9_-]{8,}|<\/?(?:script|system)\b/i.test(value);
}
