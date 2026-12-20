import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../src/content/api/http', async (importOriginal) => ({ ...await importOriginal<object>(), getJSON: vi.fn(), postForm: vi.fn(), postJSON: vi.fn()  }));
import { getJSON, postJSON } from '../../src/content/api/http';
import { followFeed, castVote, dynCommentTarget, dynReplies, dynReserve, dynSubReplies, normalizeVote, toDyn, voteInfo, type DynReserve } from '../../src/content/api/dyn';

const get = vi.mocked(getJSON);
const post = vi.mocked(postJSON);
const item = (dynamic: object = {}, basic?: object) => ({ id_str: '900001234567890123', type: 'DYNAMIC_TYPE_WORD', basic,
  modules: { module_author: { mid: 1 }, module_dynamic: dynamic } });
const emoji = { type: 'RICH_TEXT_NODE_TYPE_EMOJI', text: '[开心]', emoji: { icon_url: '//i0.hdslb.com/happy.gif' } };
beforeEach(() => vi.resetAllMocks());

it('动态缺失字段不影响后续视频，空商业信息不标为广告', async () => {
  const video = (meta: object) => item({ major: { archive: { bvid: 'BV1234567890', title: '片段', ...meta } } });
  get.mockResolvedValueOnce({ items: [{id_str:'11'}, item({ desc: {text: 1,rich_text_nodes:[null]} }),
    video({ business_info: {}, ad_info: {} }), video({is_ad: 1}), video({ad_info:{id:2}})], offset:'9', has_more: true });
  const page = await followFeed('all','');
  expect(page.more).toBe(true);
  expect(page.list[0].blocked?.action).toBe('查看详情');
  expect(page.list.slice(-3).map(d=>d.video?.ad)).toEqual([undefined, true, true]);
});

describe('转发图片', () => {
  it('保留表情和无直链的图片入口，普通正文不转换', () => {
    const desc = { text: '[开心]查看图片(2)', rich_text_nodes: [emoji, { text: '查看图片(2)', type: 'RICH_TEXT_NODE_TYPE_TEXT' }] };
    const d = toDyn({ ...item({ desc }), orig: item({ desc: { text: '原文' } }) });
    expect(d?.richText?.[0].emoji).toContain('happy.gif');
    expect(d?.richText?.at(-1)).toMatchObject({ text: '查看图片(2)', pictures: [] });
    expect(toDyn(item({ desc: { text: '查看图片(2)' } }))?.richText).toBeUndefined();
  });
  it('只接受可信图源或原站跳转', () => {
    const text = '查看图片';
    const parse = (jump_url: string) => toDyn(item({ desc: { text, rich_text_nodes: [{ text, jump_url }] } }))?.richText?.[0];
    expect(parse('//i0.hdslb.com/a.png')?.pictures).toEqual(['https://i0.hdslb.com/a.png']);
    expect(parse('//t.bilibili.com/123')?.jump).toBe('https://t.bilibili.com/123');
    expect(parse('https://t.bilibili.com.invalid/a')?.jump).toBeUndefined();
    expect(parse('javascript:void(0)')?.pictures).toEqual([]);
  });
});

describe('直播预约操作', () => {
  it('按服务器状态更新预约按钮、说明和人数，保留字符串 ID', async () => {
    const reserve: DynReserve = { rid: '900001234567890123', title: '直播', state: 0, jump_url: '', reserve_total: 10,
      desc2: { text: '10人预约', visible: true }, button: { type: 2, status: 1 } };
    vi.mocked(postJSON).mockResolvedValue({ final_btn_status: 2, desc_update: '11人预约', reserve_update: 11, toast: '预约成功' });
    expect(await dynReserve('800001234567890123', reserve)).toBe('预约成功');
    expect(postJSON).toHaveBeenCalledWith('/x/dynamic/feed/reserve/click', {
      reserve_id: reserve.rid, dynamic_id_str: '800001234567890123', cur_btn_status: 1, reserve_total: 10, spmid: '',
    });
    expect(reserve.button?.status).toBe(2); expect(reserve.reserve_total).toBe(11);
    expect(reserve.desc2?.text).toBe('11人预约');
    vi.mocked(postJSON).mockResolvedValue({ final_btn_status: 1, desc_update: '0人预约', reserve_update: 0 });
    await dynReserve('800001234567890123', reserve);
    expect(reserve.button?.status).toBe(1); expect(reserve.reserve_total).toBe(0);
  });
  it('接口失败或返回未知状态时保留原状态供重试', async () => {
    const reserve: DynReserve = { rid: '1', title: '直播', state: 0, jump_url: '', reserve_total: 10,
      button: { type: 2, status: 1 } };
    vi.mocked(postJSON).mockRejectedValue(new Error('请先登录'));
    await expect(dynReserve('2', reserve)).rejects.toThrow('请先登录');
    vi.mocked(postJSON).mockResolvedValue({ final_btn_status: 9, reserve_update: 99 });
    await expect(dynReserve('2', reserve)).rejects.toThrow('预约状态未确认');
    expect(reserve.button?.status).toBe(1); expect(reserve.reserve_total).toBe(10);
  });
});

describe('动态正文与表情', () => {
  it('直播预约保留长 ID、说明和服务器按钮状态', () => {
    const reserve = { rid: '900001234567890123', title: '周末直播', state: 0, reserve_total: 42,
      desc1: { text: '明晚 20:00' }, desc2: { text: '42人预约', visible: true }, jump_url: '//live.bilibili.com/123',
      button: { type: 2, status: 1, uncheck: { text: '预约', disable: 0 }, check: { text: '已预约', disable: 0 } } };
    const d = toDyn(item({ additional: { type: 'ADDITIONAL_TYPE_RESERVE', reserve } }))!;
    expect(d.reserve).toMatchObject({ ...reserve, jump_url: 'https://live.bilibili.com/123' });
    expect(d.url).toBe('https://www.bilibili.com/opus/900001234567890123');
    expect(toDyn({ ...item(), orig: item({ additional: { reserve } }) })?.orig?.reserve?.rid).toBe(reserve.rid);
  });
  it('预约删除状态和不可操作状态继续保留，危险链接被移除', () => {
    const d = toDyn(item({ additional: { reserve: { rid: '1', title: '已删除', state: 1,
      jump_url: 'javascript:alert(1)', desc3: { text: '详情', jump_url: 'javascript:alert(1)' } } } }))!;
    expect(d.reserve?.state).toBe(1);
    expect(d.reserve?.jump_url).toBe('');
    expect(d.reserve?.desc3?.jump_url).toBe('');
  });
  it('文字动态保留附加视频卡片和原动态评论目标', () => {
    const d = toDyn(item({ desc: { text: '律师也要黑屏处理啦' }, additional: { type: 'ADDITIONAL_TYPE_UGC',
      ugc: { title: '视频标题', cover: '//i0.hdslb.com/cover.jpg', jump_url: '//www.bilibili.com/video/BV1mdxN68E7F/', stat: { play: '2193.6万', danmaku: '39.6万' } },
    } }, { comment_type: 17, comment_id_str: '900001234567890123' }))!;
    expect(d.attachment).toEqual({ title: '视频标题', cover: 'https://i0.hdslb.com/cover.jpg', url: 'https://www.bilibili.com/video/BV1mdxN68E7F/', kind: '视频', desc: '2193.6万播放 · 39.6万弹幕' });
    expect(d.url).toBe('https://www.bilibili.com/opus/900001234567890123');
    expect(d.cmtType).toBe(17);
    expect(d.cmtOid).toBe('900001234567890123');
  });
  it('转发动态中的附加视频保留描述，缺少统计也能渲染', () => {
    const d = toDyn({ ...item(), orig: item({ additional: { ugc: { title: '原视频', cover: '//i0.hdslb.com/cover.jpg',
      jump_url: '//www.bilibili.com/video/BV1mdxN68E7F/', desc_second: '原视频简介' } } }) })!;
    expect(d.orig?.attachment?.desc).toBe('原视频简介');
    expect(d.orig?.attachment?.kind).toBe('视频');
  });
  it('附加视频与主卡片共存，并拒绝可执行协议', () => {
    const dynamic = { major: { pgc: { title: '番剧', jump_url: '//www.bilibili.com/bangumi/play/ep1' } },
      additional: { ugc: { title: '视频', jump_url: '//www.bilibili.com/video/BV1mdxN68E7F/' } } };
    const d = toDyn(item(dynamic))!;
    expect(d.link?.title).toBe('番剧');
    expect(d.attachment?.title).toBe('视频');
    dynamic.additional.ugc.jump_url = 'javascript:alert(1)';
    expect(toDyn(item(dynamic))?.attachment).toBeUndefined();
  });
  it('剧集作者进番剧页而不是共用 mid 的个人空间，普通 UP 仍进个人空间', () => {
    const dyn = (a: object, dynamic: object = { desc: { text: '今晚更新' } }) =>
      toDyn({ id_str: '900001', type: 'DYNAMIC_TYPE_PGC', modules: { module_author: a, module_dynamic: dynamic } })!;
    const pgc = { title: '第 1 话', jump_url: '//www.bilibili.com/bangumi/play/ep1', cover: '' };
    expect(dyn({ mid: 1171670, name: '镇魂街 第五季', type: 'AUTHOR_TYPE_PGC', jump_url: '//www.bilibili.com/bangumi/play/ss119021' }).authorUrl).toBe('https://www.bilibili.com/bangumi/play/ss119021');
    // 没给 jump_url 时退到卡片的剧集地址，再没有才退到 mid 的个人空间
    expect(dyn({ mid: 1171670, type: 'AUTHOR_TYPE_PGC' }, { major: { pgc } }).authorUrl).toBe('https://www.bilibili.com/bangumi/play/ep1');
    expect(dyn({ mid: 1171670, type: 'AUTHOR_TYPE_PGC' }).authorUrl).toBe('https://space.bilibili.com/1171670');
    expect(dyn({ mid: 1171670, type: 'AUTHOR_TYPE_PGC', jump_url: 'javascript:alert(1)' }).authorUrl).toBe('https://space.bilibili.com/1171670');
    for (const jump_url of ['javascript:alert(1)', 'https://user@www.bilibili.com/bangumi/play/ss119021', '://', 42, '//space.bilibili.com/1171670?from=feed']) {
      expect(dyn({ mid: 1171670, type: 'AUTHOR_TYPE_PGC', jump_url }, { major: { pgc } }).authorUrl).toBe('https://www.bilibili.com/bangumi/play/ep1');
    }
    expect(dyn({ mid: 1171670, type: 'AUTHOR_TYPE_PGC' }, { major: { pgc: { ...pgc, jump_url: 'file:///tmp/ep1' } } }).authorUrl).toBe('https://space.bilibili.com/1171670');
    expect(dyn({ mid: 1171670, type: 'AUTHOR_TYPE_PGC' }, { major: { common: pgc } }).authorUrl).toBe('https://space.bilibili.com/1171670');
    // 真实接口里普通 UP 的 jump_url 指向自己空间的动态页，保持进空间首页
    expect(dyn({ mid: 1, name: '动画魂-Anitama', type: 'AUTHOR_TYPE_NORMAL', jump_url: '//space.bilibili.com/1/dynamic' }).authorUrl).toBe('https://space.bilibili.com/1');
    expect(dyn({ mid: 1, type: 'AUTHOR_TYPE_NORMAL', jump_url: 'http://space.bilibili.com/1?from=feed#dynamic' }).authorUrl).toBe('https://space.bilibili.com/1');
    expect(toDyn(item())!.authorUrl).toBe('https://space.bilibili.com/1');
  });
  it('保留正文、换行和原始 GIF 表情地址', () => {
    const d = toDyn(item({ desc: { text: '你好[开心]\n世界', rich_text_nodes: [{ text: '你好' }, emoji, { text: '\n世界' }] } }))!;
    expect(d.text).toBe('你好[开心]\n世界');
    expect(d.richText).toEqual([{ text: '你好' }, { text: '[开心]', emoji: 'https://i0.hdslb.com/happy.gif' }, { text: '\n世界' }]);
  });
  it('opus summary 的正文和表情来自同一份数据', () => {
    const d = toDyn(item({ major: { opus: { summary: { text: '[开心]', rich_text_nodes: [emoji] } } }, desc: { text: '旧文字' } }))!;
    expect(d.text).toBe('[开心]'); expect(d.richText?.[0].emoji).toContain('happy.gif');
  });
  it('summary 没有 text 时保留 desc', () => {
    expect(toDyn(item({ major: { opus: { summary: {} } }, desc: { text: '文字' } }))?.text).toBe('文字');
  });
  it('未知节点作为文字，非法图片协议不进入图片节点', () => {
    const d = toDyn(item({ desc: { text: '[开心]@作者', rich_text_nodes: [
      { ...emoji, emoji: { icon_url: 'javascript:alert(1)' } }, { type: 'UNKNOWN', text: '@作者' },
    ] } }))!;
    expect(d.richText).toEqual([{ text: '[开心]' }, { text: '@作者' }]);
  });
  it('节点不完整时回退整段正文，不丢字', () => {
    expect(toDyn(item({ desc: { text: '完整正文', rich_text_nodes: [{ text: '不完整' }] } }))?.richText).toBeUndefined();
  });
  it('转发中的原动态保留自己的表情', () => {
    const original = item({ desc: { text: '[开心]', rich_text_nodes: [emoji] } });
    expect(toDyn({ ...item(), orig: original })?.orig?.richText?.[0].emoji).toContain('happy.gif');
  });
  it('未解锁的充电专属动态解析为占位提示卡而非空白', () => {
    const blocked = toDyn({
      id_str: '900001', type: 'DYNAMIC_TYPE_NONE',
      modules: {
        module_author: { mid: 346563107, name: '波士顿圆脸', icon_badge: { text: '充电专属' } },
        module_dynamic: {
          desc: null,
          major: {
            type: 'MAJOR_TYPE_BLOCKED',
            blocked: {
              blocked_type: 3, title: '仅充电用户可见', hint_message: '加入充电即可解锁完整内容',
              jump_url: '//space.bilibili.com/346563107', button: { text: '去充电', jump_url: 'javascript:alert(1)' },
            },
          },
        },
      },
    })!;
    expect(blocked.badge).toBe('充电专属');
    expect(blocked.blocked).toEqual({
      title: '仅充电用户可见',
      hint: '加入充电即可解锁完整内容',
      url: 'https://space.bilibili.com/346563107',
      action: '去充电',
      charging: true,
    });

    const upower = toDyn(item({ major: { type: 'MAJOR_TYPE_UPOWER_COMMON', upower_common: {
      title_prefix: '充电专属', title: '本周问答汇总', jump_url: '//www.bilibili.com/opus/900002', button: { text: '查看详情' },
    } } }))!;
    expect(upower.blocked).toMatchObject({ title: '充电专属 · 本周问答汇总', url: 'https://www.bilibili.com/opus/900002', action: '查看详情', charging: true });

    const fallback = toDyn({
      id_str: '900003', type: 'DYNAMIC_TYPE_OPUS', basic: { is_only_fans: true },
      modules: { module_author: { mid: 346563107, name: '波士顿圆脸' }, module_dynamic: { major: { type: 'MAJOR_TYPE_OPUS', opus: { summary: { text: '' } } } } },
    })!;
    expect(fallback.badge).toBe('充电专属');
    expect(fallback.blocked?.charging).toBe(true);
    expect(fallback.blocked?.title).toBe('充电专属动态');

    const deleted = toDyn(item({ major: { type: 'MAJOR_TYPE_NONE', none: { tips: '源动态已被作者删除' } } }))!;
    expect(deleted.blocked).toMatchObject({ title: '动态暂不可见', hint: '源动态已被作者删除', charging: false });

    const chargingVideo = toDyn(item({ major: { archive: { bvid: 'BVcharge1', title: '充电专属视频', badge: { text: '充电专属' } } } }))!;
    expect(chargingVideo.badge).toBe('充电专属');
    expect(chargingVideo.blocked).toBeUndefined();
  });
});

describe('评论标识与置顶评论', () => {
  it('已有评论标识不请求详情，保留大整数字符串', async () => {
    const d = toDyn(item({}, { comment_type: 17, comment_id_str: '900001234567890123' }))!;
    expect(await dynCommentTarget(d)).toEqual({ type: 17, oid: '900001234567890123' });
    expect(get).not.toHaveBeenCalled();
  });
  it('视频动态缺少 basic 时使用明确的 aid', async () => {
    const d = toDyn(item({ major: { archive: { aid: 123, bvid: 'BVtest' } } }))!;
    expect(await dynCommentTarget(d)).toEqual({ type: 1, oid: '123' }); expect(get).not.toHaveBeenCalled();
  });
  it('缺少标识时点开才查详情，成功后复用结果', async () => {
    const d = toDyn(item())!;
    get.mockResolvedValue({ item: item({}, { comment_type: 17, comment_id_str: '1001' }) });
    expect(await dynCommentTarget(d)).toEqual({ type: 17, oid: '1001' });
    await dynCommentTarget(d);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/x/polymer/web-dynamic/v1/detail', { id: d.id });
  });
  it('不支持的动态不猜测评论类型，失败交给界面回退', async () => {
    get.mockResolvedValue({ item: item() });
    expect(await dynCommentTarget(toDyn(item())!)).toBeNull();
    get.mockRejectedValue(new Error('HTTP 412'));
    await expect(dynCommentTarget(toDyn(item())!)).rejects.toThrow('HTTP 412');
  });
  it('置顶优先并去重，评论表情保留原始地址', async () => {
    const reply = (rpid: number) => ({ rpid, content: { message: '赞[开心]', emote: { '[开心]': { url: '//i0.hdslb.com/happy.png' } } } });
    get.mockResolvedValue({ top_replies: [reply(2)], upper: { top: reply(2) }, replies: [reply(1), reply(2)], page: { acount: 8 } });
    const r = await dynReplies(17, '1001');
    expect(r.list.map((x) => x.rpid)).toEqual(['2', '1']); expect(r.count).toBe(8);
    expect(r.list[0].richText).toEqual([{ text: '赞' }, { text: '[开心]', emoji: 'https://i0.hdslb.com/happy.png' }]);
  });
  it('置顶不挤掉第一页普通评论，后续页不重复合并置顶', async () => {
    const reply = (rpid: number) => ({ rpid, content: { message: `评论 ${rpid}` } });
    get.mockResolvedValue({ top_replies: [reply(99)], replies: Array.from({ length: 8 }, (_, i) => reply(i + 1)), page: { count: 10, size: 8 } });
    const first = await dynReplies(17, '1001');
    expect(first.list.map(r => r.rpid)).toEqual(['99', '1', '2', '3', '4', '5', '6', '7', '8']);
    expect(first.more).toBe(true);
    get.mockResolvedValue({ top_replies: [reply(99)], replies: [reply(9), reply(10)], page: { count: 10, size: 8 } });
    const second = await dynReplies(17, '1001', 8, 2);
    expect(second.list.map(r => r.rpid)).toEqual(['9', '10']); expect(second.more).toBe(false);
    expect(get).toHaveBeenLastCalledWith('/x/v2/reply', { type: 17, oid: '1001', sort: 1, ps: 8, pn: 2 });
    get.mockResolvedValue({ replies: [], page: { count: 100 } });
    expect((await dynReplies(17, '1001')).more).toBe(false);
  });
  it('楼中楼保留长根评论 ID，按服务器总数分页', async () => {
    const id = '900001234567890123';
    get.mockResolvedValue({ replies: [{ rpid: Number(id), rpid_str: id, member: { mid: '42' }, content: { message: '回复' } }], page: { count: 12, size: 10 } });
    const first = await dynSubReplies(17, '800001234567890123', id, 1);
    expect(get).toHaveBeenCalledWith('/x/v2/reply/reply', { type: 17, oid: '800001234567890123', root: id, pn: 1, ps: 10 });
    expect(first.list[0].rpid).toBe(id); expect(first.list[0].mid).toBe(42); expect(first.more).toBe(true);
    expect((await dynSubReplies(17, '800001234567890123', id, 2)).more).toBe(false);
    get.mockResolvedValue({ replies: [], page: { count: 12, size: 10 } });
    expect((await dynSubReplies(17, '800001234567890123', id, 1)).more).toBe(false);
  });
});

describe('动态里的投票', () => {
  const voteNode = { type: 'RICH_TEXT_NODE_TYPE_VOTE', text: '选哪款 CPU？', rid: '22363918', jump_url: '//www.bilibili.com/h5/vote?vote_id=22363918&dynamic_id=900900' };
  const rawInfo = () => ({ vote_id: '22363918', title: '选哪款 CPU？', desc: '', type: 0, choice_cnt: 1, join_num: '4485', end_time: '2000000000', status: 1,
    options: [{ opt_idx: 2, opt_desc: 'B', cnt: '1394', img_url: 'http://i0.hdslb.com/b.jpg' }, { opt_idx: 1, opt_desc: 'A', cnt: '44', img_url: '' }], my_votes: [2] });

  it('toDyn 从正文里的 VOTE 节点取投票 id（列表接口不带选项），纯文字动态没有', () => {
    const d = toDyn(item({ major: { opus: { summary: { text: '投票又来啦', rich_text_nodes: [{ text: '投票又来啦' }, voteNode] } } } }))!;
    expect(d.vote).toEqual({ id: '22363918' });
    expect(toDyn(item({ desc: { text: '普通动态' } }))!.vote).toBeUndefined();
    const onlyUrl = toDyn(item({ major: { opus: { summary: { text: 'x', rich_text_nodes: [{ ...voteNode, rid: '' }] } } } }))!;
    expect(onlyUrl.vote?.id).toBe('22363918');
    const legacy = toDyn(item({ major: { type: 'MAJOR_TYPE_VOTE', vote: { vote_id: 99, title: '老接口' } } }))!;
    expect(legacy.vote).toEqual({ id: '99', title: '老接口' });
    expect(legacy.blocked).toBeUndefined();
    const restricted = toDyn(item({ major: { type: 'MAJOR_TYPE_BLOCKED', blocked: { title: '受限动态' }, vote: { vote_id: 99 } } }))!;
    expect(restricted.blocked).toBeDefined();
    expect(restricted.vote).toBeUndefined();
  });

  it('normalizeVote：选项按 idx 排序、我的投票打标、票数和结束时间归一', () => {
    const v = normalizeVote(rawInfo(), Date.parse('2026-12-01T00:00:00Z'));
    expect(v.options.map((o) => [o.idx, o.desc, o.cnt, o.mine])).toEqual([[1, 'A', 44, false], [2, 'B', 1394, true]]);
    expect(v.options[1].img).toBe('https://i0.hdslb.com/b.jpg');
    expect(v).toMatchObject({ id: '22363918', multi: false, joinNum: 4485, myVotes: [2], ended: false });
    expect(normalizeVote({ ...rawInfo(), choice_cnt: 3 }).multi).toBe(true);
    expect(normalizeVote(rawInfo(), Date.parse('2035-01-01T00:00:00Z')).ended).toBe(true);
    expect(normalizeVote(null).options).toEqual([]);
  });

  it('voteInfo 带 dynamic_id；castVote 发 JSON 体、csrf 由 postJSON 放查询串；本地记录补上 my_votes', async () => {
    const store: Record<string, unknown> = {};
    vi.stubGlobal('chrome', { storage: { local: { get: async (k: string) => ({ [k]: store[k] }), set: async (values: object) => Object.assign(store, values) } } });
    get.mockResolvedValue({ vote_info: { ...rawInfo(), my_votes: [] } });
    const key = 'margin:vote:7:22363918';
    store[key] = [2];
    expect((await voteInfo('22363918')).myVotes).toEqual([]);
    expect(get).toHaveBeenLastCalledWith('/x/vote/vote_info', { vote_id: '22363918', platform: 'web', mobi_app: 'web' });
    expect((await voteInfo('22363918', '900900')).myVotes).toEqual([]);
    expect((await voteInfo('22363918', '900900', 8)).myVotes).toEqual([]);
    const fromLocal = await voteInfo('22363918', '900900', 7);
    expect(get).toHaveBeenLastCalledWith('/x/vote/vote_info', { vote_id: '22363918', platform: 'web', mobi_app: 'web', dynamic_id: '900900' });
    expect(fromLocal.myVotes).toEqual([2]); expect(fromLocal.options[1].mine).toBe(true);
    post.mockResolvedValue({ vote_info: { ...rawInfo(), my_votes: [1] } });
    const after = await castVote(fromLocal, [1], 7);
    expect(post).toHaveBeenCalledWith('/x/vote/do_vote', { vote_id: '22363918', votes: [1] });
    expect(after.myVotes).toEqual([1]);
    expect(store[key]).toEqual([1]);
    get.mockResolvedValue({ vote_info: rawInfo() });
    expect((await voteInfo('22363918', '900900', 7)).myVotes).toEqual([2]);
    expect(store[key]).toEqual([2]);
    get.mockResolvedValue({ vote_info: null });
    await expect(voteInfo('22363918', '900900', 7)).rejects.toThrow('投票详情暂不可用');
    const open = normalizeVote({ ...rawInfo(), my_votes: [] });
    post.mockResolvedValue({});
    expect((await castVote(open, [1], 7)).myVotes).toEqual([1]);
    vi.unstubAllGlobals();
  });
});
