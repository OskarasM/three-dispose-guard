/* The sections that hold no state and take no props. */

export function Decide() {
  return (
    <section id="need" className="decide section-shell" aria-labelledby="need-title">
      <h2 id="need-title">Do I need this?</h2>
      <div className="decide-grid">
        <div>
          <h3 className="decide-yes">Yes, if</h3>
          <ul>
            <li>several objects share the same model or image</li>
            <li>your app keeps loaded models ready, as a product viewer or configurator does</li>
            <li>your scene loads and unloads models while the page stays open</li>
          </ul>
        </div>
        <div>
          <h3>No, if</h3>
          <ul>
            <li>each object has its own model, and one part of the page creates and removes it</li>
            <li>you use React Three Fiber and share nothing, because it already cleans up</li>
            <li>your page shows one scene until the visitor leaves</li>
          </ul>
        </div>
      </div>
    </section>
  )
}

export function Limits() {
  return (
    <section className="limits section-shell" aria-labelledby="limits-title">
      <h2 id="limits-title">What it cannot do</h2>
      <ul>
        <li>It counts models and images, not megabytes. The WebGL renderer in Three.js, which this page uses, only reports counts. The newer WebGPU renderer reports bytes as well.</li>
        <li>It does not shut down the renderer. Your app still has to.</li>
        <li>It cannot see a cache you have not told it about, or stop another library deleting something.</li>
        <li>It skips anything without a <code>dispose()</code> method.</li>
        <li>It misses textures used inside TSL node materials, such as <code>colorNode = texture(t)</code>. You have to add those with a custom collector.</li>
        <li>It has not been tested with the WebGPU renderer, so it is not supported there.</li>
      </ul>
    </section>
  )
}
