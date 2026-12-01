/**
 * What the tab bundle loads for a web page (#164): alphaTab's script, music font and soundfont,
 * from jsDelivr or from the page's own folder (`tab: { alphaTab }`), the font the page asks for
 * (`tab: { font }`, which wins over the folder's), and, with a folder, the synthesizer's worker
 * from alphaTab's own file when that file is on the page's origin (checked where the worker
 * starts, against the document's real origin).
 */
import { alphaTabCdn, type TabAssets } from './index.js'
import { pageAlphaTabFolder } from './folder.js'
import { pageTabFont } from './font.js'

/** The page's alphaTab script and the assets its blocks and players use (no instrument folder). */
export function pageAlphaTabAssets(
    options: unknown,
    base: string
): { script: string; assets: TabAssets } {
    const folder = pageAlphaTabFolder(options, base)
    const files = folder ?? alphaTabCdn()
    return {
        script: files.script,
        assets: {
            scriptFile: null,
            font: pageTabFont(options) ?? files.font,
            soundFont: files.soundFont,
            // The worker from the same file as the page's alphaTab, not a blob URL: a policy with
            // `worker-src 'self'` lets it run. Rendering stays on the main thread (no `scriptFile`).
            ...(folder ? { sameOriginWorker: true } : {})
        }
    }
}
