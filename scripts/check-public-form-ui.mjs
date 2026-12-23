// Local Next dev only. All form POSTs and third-party requests are intercepted.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const load = createRequire(import.meta.url)
const { chromium } = load('playwright')
const axe = load.resolve('axe-core/axe.min.js')
const target = mkdtempSync(join(tmpdir(), 'public-forms-'))
console.log('Screenshots', target)
// Emulate the live hostname, but fetch every page/asset exclusively from loopback.
const origin = 'https://www.signatureluxeevents.com'
const local = 'http://127.0.0.1:3491'
async function main() {
  const b = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const route of ['contact', 'request-quote']) {
      const p = await b.newPage({
        reducedMotion: 'reduce',
        serviceWorkers: 'block',
      })
      p.setDefaultTimeout(5000)
      let n = 0,
        fail = true
      await p.route('**/*', async (r) => {
        const req = r.request(),
          url = req.url()
        if (url.startsWith('https://challenges.cloudflare.com/')) {
          if (fail) {
            fail = false
            return r.abort()
          }
          return r.fulfill({
            contentType: 'application/javascript',
            body: 'window.turnstile={render(el,opts){window.opts=opts;el.innerHTML="<button type=button style=width:"+(opts.size==="compact"?150:300)+"px>Mock verification</button>";el.firstChild.onclick=()=>opts.callback("test-token");return "test"},remove(){}}',
          })
        }
        if (new URL(url).origin !== origin) return r.abort()
        const localOnly = async () => {
          const path = url.slice(origin.length)
          const response = await r.fetch({
            url: local + path,
            headers: { ...req.headers(), host: new URL(local).host, origin: local },
            maxRedirects: 0,
          })
          return r.fulfill({ response })
        }
        if (url.includes('booked-dates'))
          return r.fulfill({ json: { ok: true, limitedDates: [] } })
        if (req.method() === 'POST') {
          if (!req.headers()['next-action']) return r.abort()
          n++
          const post = req.postData()
          assert(
            post.includes('test-token') && post.includes('company_website'),
          )
          if (route === 'request-quote')
            assert.equal(post.match(/event_type/g).length, 1)
          await new Promise((res) => setTimeout(res, 450))
          return r.fulfill({
            contentType: 'text/x-component',
            body:
              '0:' +
              JSON.stringify({
                a:
                  n === 1
                    ? { success: false, message: 'Please retry.' }
                    : { success: true, message: 'Thanks!', quoteNumber: 'QA' },
                i: false,
                f: '',
              }) +
              '\n',
          })
        }
        return localOnly()
      })
      await p.goto(origin + '/' + route, {
        timeout: 45000,
        waitUntil: 'domcontentloaded',
      })
      const events = () =>
        p.evaluate(() =>
          (window.dataLayer || [])
            .filter((x) => x.event === 'public_form_accepted' || x[1] === 'public_form_accepted')
            .map((x) => x.event ? x : Array.from(x)),
        )
      assert.deepEqual(await events(), [])
      const submit = p.locator('form button[type=submit]')
      await p.getByText('Retry verification').waitFor({ timeout: 20000 })
      assert(await submit.isDisabled())
      await p.getByText('Retry verification').focus()
      await p.keyboard.press('Enter')
      const verify = p.getByText('Mock verification')
      await verify.waitFor()
      await p.addScriptTag({ path: axe })
      assert.deepEqual(
        await p.evaluate(async () =>
          (await axe.run('form')).violations.map((v) => [
            v.id,
            v.nodes.map((x) => x.target),
          ]),
        ),
        [],
      )
      for (const width of [320, 375, 390, 768, 1024, 1440]) {
        await p.setViewportSize({ width, height: 920 })
        await p.screenshot({
          path: join(target, route + '-' + width + '.png'),
          fullPage: true,
        })
        assert.equal(
          await p.evaluate(() => document.documentElement.scrollWidth),
          width,
        )
        console.log(
          route,
          width,
          await p.evaluate(() => [
            document.documentElement.scrollWidth,
            document.querySelector('form').clientWidth,
            document.querySelector('form').scrollWidth,
          ]),
        )
      }
      assert(await p.locator('[name=company_website]').isHidden())
      assert.equal(
        await p.evaluate(() => opts.action),
        route === 'contact' ? 'contact' : 'quote',
      )
      await verify.click()
      await p.evaluate(() => opts['expired-callback']())
      await p.getByText('Retry verification').click()
      await verify.waitFor()
      assert(await submit.isDisabled())
      await verify.click()
      const fields =
        route === 'contact'
          ? {
              name: '测试 Person',
              email: 'test@example.com',
              subject: 'Test',
              message: 'Line one\nLine two',
            }
          : {
              customer_name: '测试 Person',
              email: 'test@example.com',
              phone: '5175551234',
              event_address: '100 Main St',
              city: 'Lansing',
              zip_code: '48911',
              guest_count: '123',
              event_start_time: '12:00',
              event_end_time: '15:00',
            }
      await p.setViewportSize({ width: 375, height: 900 })
      for (const [name, v] of Object.entries(fields))
        await p.locator('#' + name).fill(v)
      if (route !== 'contact') {
        for (const id of ['event_type', 'has_power', 'has_water']) {
          await p.locator('#' + id).click()
          await p.getByRole('option').first().click()
        }
        await p.locator('#event_date').click()
        await p.locator('button[data-day]:enabled').first().click()
      }
      assert.deepEqual(await events(), [])
      await submit.click()
      await p.getByText(/Sending\.\.\.|Submitting Request\.\.\./).waitFor()
      assert(await submit.isDisabled())
      await p.getByText('Please retry.').waitFor()
      assert(await submit.isDisabled())
      assert.deepEqual(await events(), [])
      for (const [name, v] of Object.entries(fields))
        assert.equal(await p.locator('#' + name).inputValue(), v)
      await p.setViewportSize({ width: 1440, height: 920 })
      await verify.click()
      await submit.click()
      assert.deepEqual(await events(), [])
      await p.getByText(/Message Sent!|Quote Request Received!/).waitFor()
      const expected = [
        ['event', 'public_form_accepted', {
          send_to: 'G-WWK23290W0',
          form_type: route === 'contact' ? 'contact' : 'quote',
        }],
      ]
      assert.deepEqual(await events(), expected)
      await p.setViewportSize({ width: 390, height: 900 })
      assert.deepEqual(await events(), expected)
      console.log(route, 'workflow pass')
      await p.close()
    }
  } finally {
    await b.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
