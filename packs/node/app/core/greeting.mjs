// Exemplar: a rule. Pure: everything it needs from the outside (here, the time) is passed in.
/** @typedef {import('../contracts/greeting.mjs').GreetingRequest} GreetingRequest */

/** @param {GreetingRequest} req @returns {import('../contracts/greeting.mjs').Greeting} */
export function greet(req) {
  const hour = new Date(req.at).getUTCHours();
  const part = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  return { text: `Good ${part}, ${req.name}.` };
}
