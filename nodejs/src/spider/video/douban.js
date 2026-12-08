import req from '../../util/req.js';

/**
 * 豆瓣推荐 — 纯索引源（indexs: 1，filterable: 1）
 * 数据: m.douban.com rexxar API（subject_collection 榜单分页 + movie/tv recommend 标签筛选）
 * 设计: detail / play / search 全部空壳；vod_id 带 msearch: 前缀，
 *       点击任意影片由壳端聚合搜索（msearch）从其他已启用源检索片源，本源不提供播放。
 * 分类: 影院热映/热门电影/热门剧集/国产剧/美剧/日剧/韩剧/热门动漫/热门综艺/豆瓣Top250
 *      + 电影筛选/电视筛选(recommend 标签全量筛选) + 电影榜单/电视剧榜单(榜单切换)
 * 语义参照: CatS spider/catvod/热门推荐.js（msearch 前缀 + 豆瓣榜单）去盘搜版
 *
 * 注意: 部署侧（CatS config/cat/index.js）为 bundle 手术版，与本文件保持语义同步；
 *       部署 bundle 内含上游没有的 drpyS 引擎，暂不可用本仓库构建产物直接替换。
 */

const DOUBAN_HEADERS = {
    Referer: 'https://m.douban.com/movie/',
    'User-Agent':
        'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148',
};

const DOUBAN_CLASSES = [
    { type_id: 'movie_showing', type_name: '影院热映' },
    { type_id: 'movie_hot_gaia', type_name: '热门电影' },
    { type_id: 'tv_hot', type_name: '热门剧集' },
    { type_id: 'tv_domestic', type_name: '国产剧' },
    { type_id: 'tv_american', type_name: '美剧' },
    { type_id: 'tv_japanese', type_name: '日剧' },
    { type_id: 'tv_korean', type_name: '韩剧' },
    { type_id: 'tv_animation', type_name: '热门动漫' },
    { type_id: 'show_hot', type_name: '热门综艺' },
    { type_id: 'movie_top250', type_name: '豆瓣Top250' },
    { type_id: 'movie_rec', type_name: '电影筛选' },
    { type_id: 'tv_rec', type_name: '电视筛选' },
    { type_id: 'rank_list_movie', type_name: '电影榜单' },
    { type_id: 'rank_list_tv', type_name: '电视剧榜单' },
];

const fk = (key, name, values) => ({ key, name, value: values.map(([n, v]) => ({ n, v })) });

const YEARS = [
    ['全部年代', ''], ['2026', '2026'], ['2025', '2025'], ['2024', '2024'], ['2023', '2023'],
    ['2022', '2022'], ['2021', '2021'], ['2020', '2020'], ['2019', '2019'], ['2010年代', '2010年代'],
    ['2000年代', '2000年代'], ['90年代', '90年代'], ['80年代', '80年代'], ['70年代', '70年代'], ['60年代', '60年代'], ['更早', '更早'],
];
const SORT_TRS = [['近期热度', 'T'], ['首播时间', 'R'], ['高分优先', 'S']];
const AREA = [
    ['全部地区', ''], ['华语', '华语'], ['欧美', '欧美'], ['中国', '中国'], ['美国', '美国'], ['中国香港', '中国香港'],
    ['中国台湾', '中国台湾'], ['韩国', '韩国'], ['日本', '日本'], ['英国', '英国'], ['法国', '法国'], ['德国', '德国'],
    ['意大利', '意大利'], ['西班牙', '西班牙'], ['印度', '印度'], ['泰国', '泰国'], ['俄罗斯', '俄罗斯'],
    ['加拿大', '加拿大'], ['澳大利亚', '澳大利亚'], ['瑞典', '瑞典'], ['丹麦', '丹麦'], ['巴西', '巴西'],
    ['菲律宾', '菲律宾'], ['爱尔兰', '爱尔兰'],
];
const TYPE_MOVIE = [
    ['全部类型', ''], ['喜剧', '喜剧'], ['爱情', '爱情'], ['动作', '动作'], ['科幻', '科幻'], ['动画', '动画'],
    ['悬疑', '悬疑'], ['犯罪', '犯罪'], ['惊悚', '惊悚'], ['冒险', '冒险'], ['音乐', '音乐'], ['历史', '历史'],
    ['奇幻', '奇幻'], ['恐怖', '恐怖'], ['战争', '战争'], ['传记', '传记'], ['歌舞', '歌舞'], ['武侠', '武侠'],
    ['灾难', '灾难'], ['西部', '西部'], ['纪录片', '纪录片'], ['短片', '短片'],
];
const TYPE_TV = [['不限', ''], ['电视剧', '电视剧'], ['综艺', '综艺']];
const FORM_TV = [
    ['不限', ''], ['喜剧', '喜剧'], ['爱情', '爱情'], ['悬疑', '悬疑'], ['动画', '动画'], ['武侠', '武侠'],
    ['古装', '古装'], ['家庭', '家庭'], ['犯罪', '犯罪'], ['科幻', '科幻'], ['恐怖', '恐怖'], ['历史', '历史'],
    ['战争', '战争'], ['动作', '动作'], ['冒险', '冒险'], ['传记', '传记'], ['剧情', '剧情'], ['奇幻', '奇幻'],
    ['惊悚', '惊悚'], ['灾难', '灾难'], ['歌舞', '歌舞'], ['音乐', '音乐'],
];
const FORM_SHOW = [['不限', ''], ['真人秀', '真人秀'], ['脱口秀', '脱口秀'], ['音乐', '音乐'], ['歌舞', '歌舞']];
const PLATFORM = [
    ['全部', ''], ['腾讯视频', '腾讯视频'], ['爱奇艺', '爱奇艺'], ['优酷', '优酷'], ['湖南卫视', '湖南卫视'],
    ['Netflix', 'Netflix'], ['HBO', 'HBO'], ['BBC', 'BBC'], ['NHK', 'NHK'], ['CBS', 'CBS'], ['NBC', 'NBC'], ['tvN', 'tvN'],
];
const RANK_MOVIE = [
    ['实时热门电影', 'movie_real_time_hotest'], ['一周口碑电影榜', 'movie_weekly_best'], ['豆瓣电影Top250', 'movie_top250'],
];
const RANK_TV = [
    ['实时热门电视', 'tv_real_time_hotest'], ['华语口碑剧集榜', 'tv_chinese_best_weekly'],
    ['全球口碑剧集榜', 'tv_global_best_weekly'], ['国内口碑综艺榜', 'show_chinese_best_weekly'],
    ['国外口碑综艺榜', 'show_global_best_weekly'],
];
const SHOW_TYPE = [['综合', 'show_hot'], ['国内', 'show_domestic'], ['国外', 'show_foreign']];

const DOUBAN_FILTERS = {
    movie_rec: [fk('类型', '类型', TYPE_MOVIE), fk('地区', '地区', AREA), fk('sort', '排序', SORT_TRS), fk('年代', '年代', YEARS)],
    tv_rec: [fk('类型', '类型', TYPE_TV), fk('电视剧形式', '电视剧形式', FORM_TV), fk('综艺形式', '综艺形式', FORM_SHOW), fk('地区', '地区', AREA), fk('sort', '排序', SORT_TRS), fk('年代', '年代', YEARS), fk('平台', '平台', PLATFORM)],
    rank_list_movie: [fk('榜单', '榜单', RANK_MOVIE)],
    rank_list_tv: [fk('榜单', '榜单', RANK_TV)],
    show_hot: [fk('分类', '分类', SHOW_TYPE)],
};

async function fetchCollection(collectionId, start = 0, count = 20) {
    const url = `https://m.douban.com/rexxar/api/v2/subject_collection/${encodeURIComponent(collectionId)}/items?start=${start}&count=${count}`;
    const resp = await req.get(url, { headers: DOUBAN_HEADERS, timeout: 12000 });
    return resp.data || {};
}

/** recommend 标签筛选（移植 热门推荐.js buildTags 顺序） */
async function fetchRecommend(mode, ext, start, count) {
    const tags = [];
    if (ext['类型']) tags.push(ext['类型']);
    if (ext['电视剧形式']) tags.push(ext['电视剧形式']);
    if (ext['综艺形式']) tags.push(ext['综艺形式']);
    if (ext['地区']) tags.push(ext['地区']);
    if (ext['平台']) tags.push(ext['平台']);
    if (ext['年代']) tags.push(ext['年代']);
    const url = `https://m.douban.com/rexxar/api/v2/${mode}/recommend?start=${start}&count=${count}&sort=${ext.sort || 'T'}&tags=${encodeURIComponent(tags.join(','))}`;
    const resp = await req.get(url, { headers: DOUBAN_HEADERS, timeout: 12000 });
    return resp.data || {};
}

function mapDoubanItems(items = []) {
    return (items || [])
        .filter((item) => item && item.title)
        .map((item) => {
            const score = item.rating && item.rating.value ? `★ ${Number(item.rating.value).toFixed(1)}` : '';
            const sub = item.episodes_info || (item.card_subtitle && item.card_subtitle.split('/')[0].trim()) || '';
            return {
                vod_id: 'msearch:' + (item.id || item.title),
                vod_name: item.title,
                vod_pic: (item.cover && item.cover.url) || (item.pic && item.pic.normal) || '',
                vod_remarks: [score, sub].filter(Boolean).join(' · '),
            };
        });
}

async function init(_inReq, _outResp) {
    return {};
}

async function home(_inReq, _outResp) {
    let list = [];
    try {
        const data = await fetchCollection('movie_showing', 0, 20);
        list = mapDoubanItems(data.subject_collection_items || []);
    } catch (e) {
        // 豆瓣超时不影响首页分类加载
    }
    return { class: DOUBAN_CLASSES, filters: DOUBAN_FILTERS, list };
}

async function category(inReq, _outResp) {
    const body = inReq.body || {};
    const tid = String(body.id || 'movie_showing').trim();
    const ext = body.filters || {};
    const page = Math.max(1, parseInt(body.page) || 1);
    const count = 20;
    const start = (page - 1) * count;
    try {
        let data;
        if (tid === 'movie_rec') data = await fetchRecommend('movie', ext, start, count);
        else if (tid === 'tv_rec') data = await fetchRecommend('tv', ext, start, count);
        else if (tid === 'rank_list_movie') data = await fetchCollection(ext['榜单'] || 'movie_real_time_hotest', start, count);
        else if (tid === 'rank_list_tv') data = await fetchCollection(ext['榜单'] || 'tv_real_time_hotest', start, count);
        else if (tid === 'show_hot') data = await fetchCollection(ext['分类'] || 'show_hot', start, count);
        else data = await fetchCollection(tid, start, count);
        const list = mapDoubanItems(data.items || data.subject_collection_items || []);
        const total = Number(data.total || 0);
        const pagecount =
            total > 0 ? Math.max(1, Math.ceil(total / count)) : list.length < count ? page : page + 1;
        return { page, pagecount, limit: count, total, list };
    } catch (e) {
        return { page, pagecount: 1, limit: count, total: 0, list: [] };
    }
}

async function detail(_inReq, _outResp) {
    return {};
}

async function play(_inReq, _outResp) {
    return {};
}

async function search(_inReq, _outResp) {
    return { page: 1, pagecount: 1, list: [] };
}

export default {
    meta: {
        key: 'douban',
        name: '豆瓣推荐',
        type: 3,
        indexs: 1,
        searchable: 0,
        quickSearch: 0,
        filterable: 1,
    },
    api: async (fastify) => {
        fastify.post('/init', init);
        fastify.post('/home', home);
        fastify.post('/category', category);
        fastify.post('/detail', detail);
        fastify.post('/play', play);
        fastify.post('/search', search);
    },
};
