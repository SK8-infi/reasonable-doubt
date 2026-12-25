/** Works something out once for every file or passage, and keeps it without writing into what it was given. */
export const once = (work) => {
  const known = new WeakMap();
  return (x) => {
    if (!known.has(x)) known.set(x, work(x));
    return known.get(x);
  };
};
