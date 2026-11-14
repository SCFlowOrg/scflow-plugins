// The import of a `.md` file as text, such as the body of a skill in a module
// source (`with { type: "text" }`).
declare module "*.md" {
  const text: string;
  export default text;
}
