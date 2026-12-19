// Exemplar: a contract. The one home of a shape that more than one layer uses. Replace it with the first real
// contract and keep the form: a typedef, and a parser that turns untrusted input into the shape or says why not.

/** @typedef {{ name: string, at: string }} GreetingRequest */
/** @typedef {{ text: string }} Greeting */

/** @returns {{ ok: true, value: GreetingRequest } | { ok: false, error: string }} */
export function parseGreetingRequest(input) {
  const name = String(input?.name ?? '').trim();
  if (!name) return { ok: false, error: 'name is required' };
  if (name.length > 80) return { ok: false, error: 'name is longer than 80 characters' };
  return { ok: true, value: { name, at: String(input.at) } };
}
