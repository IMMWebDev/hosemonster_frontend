/** The dash a calculator shows before there's an answer. */
export default function Blank() {
  return (
    <>
      <span aria-hidden="true">—</span>
      <span className="sr-only">Not calculated yet</span>
    </>
  );
}
