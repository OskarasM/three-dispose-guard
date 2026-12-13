import { ArrowIcon, CodeCard, InstallCommand } from '../chrome'
import { API_GUIDE_URL, INSTALL_COMMAND, R3F_GUIDE_URL } from '../site'

const example = `const registry = createResourceRegistry({
  mode: 'audit', // later: 'dispose'
})
const cache = createR3FResourceCache({ registry })

<R3FResourceCacheProvider cache={cache}>
  <ProductModel />
</R3FResourceCacheProvider>

function ProductModel() {
  const gltf = useGuardedLoader(GLTFLoader, '/shoe.glb')
  return <GuardedPrimitive object={gltf.scene} />
}

// Call this when your app is done with the file.
export function releaseProductAssets() {
  cache.evict(GLTFLoader, '/shoe.glb')
}`

export function QuickStart() {
  return (
    <section id="quickstart" className="quickstart section-shell" aria-labelledby="quickstart-title">
      <div className="quickstart-copy">
        <h2 id="quickstart-title">Set it up</h2>
        <InstallCommand command={INSTALL_COMMAND} id="quickstart-install" />
        <ol className="guide-steps">
          <li>
            <h3>Start in audit mode</h3>
            <p>It reports what it would delete and deletes nothing. Switch to <code>dispose</code> when the report looks right.</p>
          </li>
          <li>
            <h3>Load models through the cache</h3>
            <p>Every component that asks for the same file shares one copy.</p>
          </li>
          <li>
            <h3>Say when you are done with a file</h3>
            <p>Call <code>evict</code>. The model is deleted once the last object using it has gone.</p>
          </li>
        </ol>
        <nav className="quickstart-links" aria-label="Developer documentation">
          <a className="text-button" href={R3F_GUIDE_URL}>React Three Fiber guide <ArrowIcon /></a>
          <a className="text-button" href={API_GUIDE_URL}>API reference <ArrowIcon /></a>
        </nav>
      </div>
      <CodeCard filename="ProductModel.tsx">{example}</CodeCard>
    </section>
  )
}
