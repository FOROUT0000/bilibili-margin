// 个人空间粉丝勋章 + 播放页 HD 分栏布局回归验证：
// 1. 空间页 acc/info 返回佩戴中的 fans_medal 时，在顶栏身份行展示粉丝勋章名称与等级，并可跳转对应 UP 主空间；未佩戴时不显示；
// 2. 播放页 HD 分栏布局默认关闭；在设置中开启后解锁宽度与默认标签选项，右栏展示「评论 / 相关推荐」切换并独立滚动；
// 3. 切到宽屏或窗口缩窄（<1024px）时自动暂退并将 #commentapp 归位至左栏，恢复后重新激活；关闭开关立即恢复常规布局。
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { installMocks } from './mocks.mjs';

const out = resolve(process.env.SMOKE_OUT || 'tests/artifacts/space-medal-and-watch-hd');
mkdirSync(out, { recursive: true });
const ext = resolve(process.env.SMOKE_EXT || 'dist');
const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'margin-medal-hd-')), {
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : { channel: 'chromium' }),
  headless: true, ignoreDefaultArgs: ['--hide-scrollbars'],
  // Hosted Ubuntu runners restrict unprivileged namespaces. Use Playwright's default there.
  chromiumSandbox: process.env.GITHUB_ACTIONS && process.platform === 'linux' ? undefined : true,
  viewport: { width: 1440, height: 900 },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`],
});

const results = [];
const errors = [];
let wearMedal = true;

try {
  await installMocks(ctx, (u) => {
    if (u.includes('acc/info')) {
      return {
        code: 0,
        data: {
          name: '迷途羔羊sdzf',
          face: 'https://i0.hdslb.com/bfs/face/medal.jpg',
          sign: '把 B 站读成一本杂志。',
          level: 6,
          top_photo: '',
          official: { title: '' },
          vip: { label: { text: '年度大会员' } },
          fans_medal: {
            show: true,
            wear: wearMedal,
            medal: {
              target_id: 2333,
              level: 27,
              medal_name: '小总包',
              medal_color: 6850801,
              medal_color_start: 4947412,
              medal_color_end: 6850801,
              medal_color_border: 6850801,
              guard_level: 0,
              light_status: 1,
            },
          },
          is_followed: false,
        },
      };
    }
    return null;
  });

  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker');
  const setSettings = (patch) => worker.evaluate(async (p) => {
    const k = 'margin:settings';
    const cur = (await chrome.storage.local.get(k))[k] || {};
    await chrome.storage.local.set({ [k]: { ...cur, ...p } });
  }, patch);

  await setSettings({
    intro: false, weather: false, footprint: false, bg: { mode: 'off' }, theme: 'dark',
    autoWeb: false, wide: false, watchHeaderHide: false, watchHdLayout: false, watchHdWidth: 400, watchHdTab: 'comments',
  });

  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));

  // 1) 个人空间粉丝勋章（暗色 + 亮色截图）
  for (const theme of ['dark', 'light']) {
    await setSettings({ theme });
    await page.goto('https://space.bilibili.com/400978729/video');
    const medal = page.locator('#margin-root .sp-kicker .sp-medal');
    await medal.waitFor();
    const info = await medal.evaluate((el) => ({
      name: el.querySelector('.sp-medal-name')?.textContent,
      level: el.querySelector('.sp-medal-lv')?.textContent,
      href: el.getAttribute('href'),
      rect: el.getBoundingClientRect().toJSON(),
    }));
    assert.equal(info.name, '小总包');
    assert.equal(info.level, '27');
    assert.equal(info.href, 'https://space.bilibili.com/2333');
    assert(info.rect.width > 40 && info.rect.height >= 16, JSON.stringify(info));
    await page.screenshot({ path: join(out, `space-medal-${theme}.png`), clip: { x: 0, y: 0, width: 1440, height: 340 } });
  }
  results.push('space hero renders equipped fan medal with name, level, and target link in both themes');

  // 未佩戴时不展示勋章
  wearMedal = false;
  await page.goto('https://space.bilibili.com/400978729/video');
  await page.locator('#margin-root .sp-who h1').waitFor();
  assert.equal(await page.locator('#margin-root .sp-kicker .sp-medal').count(), 0);
  results.push('space hero hides fan medal when wear is false');

  // 2) 播放页 HD 分栏布局
  await setSettings({ theme: 'dark', watchHdLayout: false, watchHdWidth: 400, watchHdTab: 'comments' });
  await page.goto('https://www.bilibili.com/video/BV1mdxN68E7F/');
  await page.locator('#margin-watch-top .top').waitFor({ state: 'attached' });
  // Exercise the native title link, including drag selection and purposeful navigation.
  const title = page.locator('#fixture-title a');
  await page.evaluate(() => {
    const h = document.createElement('h1');
    h.id = 'fixture-title';
    h.className = 'video-title';
    h.style.cssText = 'position:fixed;top:170px;left:120px;z-index:999999';
    h.innerHTML = '<a href="'+location.pathname+'">Album Title 2026</a>';
    document.body.append(h);
  });
  const bounds = await title.boundingBox();
  await page.mouse.move(bounds.x + 1, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width - 1, bounds.y + bounds.height / 2, { steps: 12 });
  await page.mouse.up();
  assert.match(await page.evaluate(() => String(getSelection())), /Album Title/);
  assert.deepEqual(await title.evaluate(a => ['', '?p=2', '?t=95'].map(search => {
    a.href = location.pathname + search;
    let reached = false;
    a.addEventListener('click', e => { reached = true; e.preventDefault(); }, {once:true});
    a.dispatchEvent(new MouseEvent('click', {bubbles:true, cancelable:true}));
    return reached;
  })), [false,true,true]);
  await page.locator('#fixture-title').evaluate(el => el.remove());
  results.push('title supports forward selection, retains part and timestamp links');
  // 补充真实高度的评论区与 UP 卡片以便测试独立滚动与视觉呈现
  const enrichWatch = () => page.evaluate(() => {
    const right = document.querySelector('.right-container');
    if (right) right.style.pointerEvents = 'none';
    if (right && !right.querySelector('.up-panel-container')) {
      const up = document.createElement('div');
      up.className = 'up-panel-container';
      up.textContent = '理查德-猴小居士 · UP 主信息卡片';
      right.prepend(up);
    }
    const left = document.querySelector('.left-container');
    if (left && !left.querySelector('.video-toolbar-container')) {
      const tb = document.createElement('div');
      tb.className = 'video-toolbar-container';
      tb.textContent = '点赞 522 · 投币 273 · 收藏 674';
      const desc = document.createElement('div');
      desc.className = 'video-desc-container';
      desc.style.minHeight = '640px';
      desc.textContent = '视频简介与分集信息区域（用于验证左栏独立滚动）';
      const comment = document.getElementById('commentapp');
      comment.before(tb, desc);
    }
    const comment = document.getElementById('commentapp');
    if (comment) {
      comment.style.minHeight = '1600px';
      comment.textContent = '评论区内容：在 HD 分栏布局下位于右侧独立滚动，不遮挡左侧视频播放。';
    }
  });
  await enrichWatch();

  // 默认关闭：无 HD 类，#commentapp 留在 .left-container
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains('margin-watch-hd-active')), false);
  assert.equal(await page.evaluate(() => !!document.querySelector('.left-container #commentapp')), true);

  // 通过设置页打开「HD 分栏布局」，并验证从属项解锁
  await page.locator('#margin-watch-top .hd-settings').click();
  const dialog = page.getByRole('dialog', { name: '设置', exact: true });
  await dialog.getByRole('tab', { name: '播放页', exact: true }).click();
  const hdSwitch = dialog.getByRole('switch', { name: 'HD 分栏布局', exact: true });
  assert.equal(await hdSwitch.getAttribute('aria-checked'), 'false');
  const width440 = dialog.getByRole('radio', { name: '440px', exact: true });
  assert.equal(await width440.isDisabled(), true, 'HD width control should be disabled while HD layout is off');
  await hdSwitch.click();
  await page.waitForFunction(() => document.documentElement.classList.contains('margin-watch-hd-active'));
  assert.equal(await width440.isDisabled(), false, 'HD width control should unlock when HD layout is enabled');
  await width440.click();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });

  await page.addStyleTag({ content: '.right-container{pointer-events:none}' });
  const scrollPane = page.locator('.right-container-inner, .right-container:not(:has(.right-container-inner))').first();
  const thumb = await scrollPane.evaluate(el => {
    el.scrollTop = 0;
    const r = el.getBoundingClientRect();
    return { x: r.right - (r.width - el.clientWidth) / 2, y: r.top + 21, w: r.width - el.clientWidth,
      left: document.querySelector('.left-container').scrollTop, pe: getComputedStyle(el).pointerEvents };
  });
  assert.equal(thumb.pe, 'auto');
  if (thumb.w > 0) {
    await page.mouse.move(thumb.x, thumb.y);
    await page.mouse.down();
    await page.mouse.move(thumb.x, thumb.y + 145, { steps: 12 });
    await page.mouse.up();
    assert.ok(await scrollPane.evaluate(el => el.scrollTop) > 0);
    assert.deepEqual(await page.evaluate(() => [scrollY, document.querySelector('.left-container').scrollTop]), [0,thumb.left]);
    await scrollPane.evaluate(el => el.scrollTop = 0);
    results.push('Native scrollbar drag is independent of the player');
  }
  // 验证分栏结构、440px 宽度、#commentapp 移入右栏、左右独立滚动
  const hdState = await page.evaluate(() => {
    const de = document.documentElement;
    const left = document.querySelector('.left-container');
    const right = document.querySelector('.right-container');
    const rec = document.querySelector('.recommend-list-v1');
    const slot = document.getElementById('margin-hd-comments-slot');
    const comment = document.getElementById('commentapp');
    right.scrollTop = 420;
    const rightScrolled = right.scrollTop;
    const leftScroll = left.scrollTop;
    right.scrollTop = 0;
    return {
      active: de.classList.contains('margin-watch-hd-active'),
      tab: de.dataset.marginHdTab,
      widthVar: de.style.getPropertyValue('--m-hd-width'),
      rightWidth: Math.round(right.getBoundingClientRect().width),
      commentInSlot: !!slot && slot.contains(comment),
      recDisplay: getComputedStyle(rec).display,
      rightScrolled,
      leftScroll,
    };
  });
  assert.equal(hdState.active, true);
  assert.equal(hdState.tab, 'comments');
  assert.equal(hdState.widthVar, '440px');
  assert(Math.abs(hdState.rightWidth - 440) <= 2, JSON.stringify(hdState));
  assert.equal(hdState.commentInSlot, true);
  assert.equal(hdState.recDisplay, 'none');
  assert(hdState.rightScrolled >= 300 && hdState.leftScroll === 0, JSON.stringify(hdState));
  await setSettings({ watchHeaderHide: true });
  await page.mouse.move(400, 400);
  await scrollPane.evaluate(async pane => {
    const player = document.querySelector('#playerWrap, .bpx-player-container');
    const before = player.getBoundingClientRect().top;
    pane.scrollTop = 410;
    for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame);
    if (Math.abs(player.getBoundingClientRect().top - before) > 1) throw new Error('comment scroll moved video');
    pane.scrollTop = 0;
  });
  const leftPane = page.locator('.video-container-v1 > .left-container');
  await leftPane.evaluate(el => {
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
    el.scrollTop = 45;
  });
  await page.waitForFunction(() => document.querySelector('.left-container').scrollTop >= 40);
  await leftPane.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await page.waitForFunction(() => document.documentElement.classList.contains('margin-watch-header-hidden'));
  await leftPane.evaluate(async el => {
    for (let i = 0; i < 15; i++) await new Promise(requestAnimationFrame);
    if (!document.documentElement.classList.contains('margin-watch-header-hidden')) throw new Error('header bounced at the bottom');
    const card = el.querySelector('.m-wcard'), player = el.querySelector('#playerWrap') ?? el.querySelector('.bpx-player-container');
    if (!card || !player || Math.abs(card.getBoundingClientRect().top - player.getBoundingClientRect().top) > 2) throw new Error('scrolled card lost alignment');
    el.scrollTop = 0;
  });
  await page.waitForFunction(() => !document.documentElement.classList.contains('margin-watch-header-hidden'));
  await setSettings({ watchHeaderHide: false });
  await page.screenshot({ path: join(out, 'watch-hd-comments-dark.png') });

  // 切换到「相关推荐」标签
  await page.locator('#margin-hd-tabs [data-tab="recommend"]').click();
  await page.waitForTimeout(200);
  const recState = await page.evaluate(() => ({
    tab: document.documentElement.dataset.marginHdTab,
    recSelected: document.querySelector('#margin-hd-tabs [data-tab="recommend"]').getAttribute('aria-selected'),
    commentsSelected: document.querySelector('#margin-hd-tabs [data-tab="comments"]').getAttribute('aria-selected'),
    slotDisplay: getComputedStyle(document.getElementById('margin-hd-comments-slot')).display,
    recDisplay: getComputedStyle(document.querySelector('.recommend-list-v1')).display,
  }));
  assert.equal(recState.tab, 'recommend');
  assert.equal(recState.recSelected, 'true');
  assert.equal(recState.commentsSelected, 'false');
  assert.equal(recState.slotDisplay, 'none');
  assert.notEqual(recState.recDisplay, 'none');
  await page.screenshot({ path: join(out, 'watch-hd-recommend-dark.png') });

  // Keep the native action's target when the extension moves comments into the right pane.
  await page.evaluate(() => {
    const comments = document.createElement('bili-comments');
    const thread = comments.attachShadow({ mode: 'open' });
    for (const id of ['771', '772']) {
      const actions = document.createElement('bili-comment-action-buttons-renderer');
      actions.dataset.fixtureComment = id;
      const root = actions.attachShadow({ mode: 'open' });
      root.innerHTML = `<style>:host{display:block;width:600px}div{display:flex;position:relative;width:600px;height:20px}#reply{display:none;position:absolute;left:510px}#more{position:absolute;right:-60px}</style><div><span id=pubdate>今天 IP属地：测试</span><button>点赞</button><button id=reply>回复</button><button id=more>更多</button></div>`;
      root.querySelector('#reply').addEventListener('click', () => {
        const editor = document.createElement('textarea');
        editor.dataset.parent = id;
        const box = document.createElement('bili-comment-box');
        const shadow = box.attachShadow({mode:'open'});
        shadow.innerHTML = '<style>:host{display:block;width:520px}#footer{display:flex;height:30px;overflow:hidden}#tools{flex:none;width:270px}</style><div id="footer"><div id="tools">表情</div><div id="pub"><button>发布</button></div></div>';
        shadow.querySelector('button').onclick = () => { box.dataset.sent = id + ':' + editor.value; };
        root.append(editor, box);
        editor.focus();
      });
      thread.append(actions);
    }
    document.getElementById('commentapp').prepend(comments);
  });
  const hdComments = page.locator('#margin-hd-comments-slot bili-comments');
  assert.equal(await hdComments.getByRole('button', { name: '回复', exact: true }).first().isVisible(), false);

  // 亮色主题截一张评论视图确认可读性
  await setSettings({ theme: 'light' });
  await page.locator('#margin-hd-tabs [data-tab="comments"]').click();
  for (const width of [360, 440, 400]) {
    await setSettings({ watchHdWidth: width });
    await page.waitForFunction(w => Math.abs(document.querySelector('#margin-hd-comments-slot').closest('.right-container').getBoundingClientRect().width - w) < 1, width, { timeout: 4000 });
    const slot = await hdComments.boundingBox();
    for (const action of await hdComments.locator('#reply,#more').all()) {
      const b = await action.boundingBox();
      assert(b && b.x >= slot.x - 1 && b.x + b.width <= slot.x + slot.width + 1, JSON.stringify({slot,b}));
    }
  }
  await hdComments.locator('[data-fixture-comment="772"]').getByRole('button', { name: '回复', exact: true }).click();
  await hdComments.locator('textarea[data-parent="772"]').fill('仅用于本地测试');
  assert.equal(await hdComments.locator('textarea[data-parent="771"]').count(), 0);
  const publish = hdComments.locator('#pub button');
  await publish.scrollIntoViewIfNeeded();
  await publish.click({timeout:4000});
  assert.equal(await hdComments.locator('bili-comment-box').getAttribute('data-sent'), '772:仅用于本地测试');
  for (const opacity of [0, 60, -1]) {
    await setSettings({ commentOpacity: opacity });
    await page.waitForFunction(value => {
      const el = document.getElementById('commentapp');
      if (!el || getComputedStyle(el).opacity !== '1') return false;
      if (value === -1) return !document.documentElement.hasAttribute('data-margin-comment-opacity');
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.fillStyle = getComputedStyle(el).backgroundColor;
      ctx.fillRect(0,0,1,1);
      return Math.abs(ctx.getImageData(0,0,1,1).data[3] - 2.55 * value) < 2;
    }, opacity, { timeout: 4000 });
  }
  await page.screenshot({ path: join(out, 'watch-hd-comments-light.png') });
  results.push('HD comments shows the native reply action and opens the selected comment editor');
  results.push('watch HD split layout mounts right-pane tabs, moves #commentapp live, and scrolls panes independently');

  // The live comment renderer must never disconnect across fullscreen.
  await page.evaluate(() => {
    window.commentDisconnects = 0;
    customElements.define('fixture-comment-thread', class extends HTMLElement {
      disconnectedCallback() { window.commentDisconnects++; }
    });
    document.getElementById('commentapp').append(document.createElement('fixture-comment-thread'));
    document.querySelector('.bpx-player-container').dataset.screen = 'full';
  });
  await page.waitForFunction(() => !document.documentElement.classList.contains('margin-watch-hd-active'));
  await page.evaluate(() => { document.querySelector('.bpx-player-container').dataset.screen = 'normal'; });
  await page.waitForFunction(() => document.documentElement.classList.contains('margin-watch-hd-active'));
  assert.equal(await page.evaluate(() => window.commentDisconnects), 0);
  // 缩窄视口 < 1024px 自动暂退并归位 #commentapp
  await page.setViewportSize({ width: 920, height: 760 });
  await page.waitForFunction(() => !document.documentElement.classList.contains('margin-watch-hd-active'));
  assert.equal(await page.evaluate(() => !!document.querySelector('.left-container #commentapp')), true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForFunction(() => document.documentElement.classList.contains('margin-watch-hd-active'));
  assert.equal(await page.evaluate(() => !!document.querySelector('#margin-hd-comments-slot #commentapp')), true);

  // 切宽屏模式自动暂退，退出后恢复；关闭开关立即恢复常规布局
  await page.evaluate(() => { document.querySelector('.bpx-player-container').dataset.screen = 'wide'; });
  await page.waitForFunction(() => !document.documentElement.classList.contains('margin-watch-hd-active'));
  assert.equal(await page.evaluate(() => !!document.querySelector('.left-container #commentapp')), true);
  await page.evaluate(() => { document.querySelector('.bpx-player-container').dataset.screen = 'normal'; });
  await page.waitForFunction(() => document.documentElement.classList.contains('margin-watch-hd-active'));

  await setSettings({ watchHdLayout: false });
  await page.waitForFunction(() => !document.documentElement.classList.contains('margin-watch-hd-active'));
  assert.equal(await page.evaluate(() => !!document.querySelector('.left-container #commentapp') && !document.getElementById('margin-hd-tabs')), true);
  await page.evaluate(() => {
    const player = document.querySelector('.bpx-player-container');
    const docker = document.createElement('div');
    docker.className = 'bpx-docker bpx-docker-major bpx-state-light-off';
    player.before(docker);
    docker.append(player);
  });
  await page.waitForSelector('#margin-watch-shade', { state: 'attached' });
  assert.ok(await page.evaluate(() => {
    const shade = document.getElementById('margin-watch-shade');
    const player = document.querySelector('.bpx-player-container');
    const a = shade.getBoundingClientRect(), b = player.getBoundingClientRect();
    return Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1 &&
      getComputedStyle(shade).pointerEvents === 'none' && getComputedStyle(shade).boxShadow !== 'none';
  }));
  await page.evaluate(() => document.querySelector('.bpx-docker').classList.remove('bpx-state-light-off'));
  await page.waitForSelector('#margin-watch-shade', { state: 'detached' });
  await page.route('https://www.bilibili.com/list/watchlater?bvid=*', route => route.fulfill({
    contentType: 'text/html', body: '<main class="playlist-container" data-server-rendered="true"><div class="playlist-container--left"><div class="bpx-player-container"></div><section id="comment"></section></div><aside class="playlist-container--right"></aside></main>',
  }));
  await setSettings({ watchHdLayout: true });
  await page.goto('https://www.bilibili.com/list/watchlater?bvid=BV1mdxN68E7F');
  await page.waitForFunction(() => document.documentElement.dataset.marginHdPreview === 'comments');
  assert.equal(await page.locator('.playlist-container').evaluate(el => getComputedStyle(el).display), 'grid');
  assert.equal(await page.locator('#comment').isVisible(), false);
  await page.locator('.playlist-container').evaluate(el => el.removeAttribute('data-server-rendered'));
  await page.locator('.playlist-container--right #margin-hd-comments-slot #comment').waitFor({ state: 'attached' });
  assert.equal(await page.locator('.playlist-container').evaluate(el => getComputedStyle(el).display), 'grid');
  results.push('watch HD layout suspends cleanly on narrow/wide viewports and restores #commentapp when turned off');

  assert.deepEqual(errors, []);
  results.forEach((r) => console.log('PASS ' + r));
} finally {
  writeFileSync(join(out, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  await ctx.close();
}
