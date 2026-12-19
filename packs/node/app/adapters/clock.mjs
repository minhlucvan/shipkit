// Exemplar: an adapter. The only place that touches the outside world (here, the clock), returning plain values.
export const now = () => new Date().toISOString();
