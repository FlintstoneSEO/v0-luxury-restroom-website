export function Honeypot() {
  return (
    <div hidden aria-hidden="true">
      <label>
        Company website
        <input name="company_website" type="text" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  )
}
