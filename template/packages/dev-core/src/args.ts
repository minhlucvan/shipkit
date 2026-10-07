/** The argument after `name`, or undefined when the flag is absent or has nothing after it. */
export function argValue(args: string[], name: string): string | undefined {
  const i = args.indexOf(name)
  return i < 0 ? undefined : args[i + 1]
}
