import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArticleApiError } from '../lib/api';
import { activeArticleSource } from '../lib/article-source';
import type { Article } from '../../backend/src/articles/article.types';
import type { ArticleWriteInput } from '../lib/article-form';
import ArticleEditor from './ArticleEditor';
import CategoryManager from './CategoryManager';
import type { CategoryInput } from '../lib/category-content';
import { categoryPublisher } from '../lib/category-publisher';
import type { MyselfContent } from '../lib/myself-content';
import { isProfileConflict, myselfPublisher } from '../lib/myself-publisher';
import '../admin-ui.css';

const TOKEN_KEY = 'blog_admin_token';

const toMessage = (error: unknown) => {
  if (error instanceof ArticleApiError) {
    if (error.status === 401) {
      return activeArticleSource.kind === 'api'
        ? '后端管理令牌不正确，请核对服务器上的 ADMIN_TOKEN'
        : 'Token 无效或已过期，请重新生成一个';
    }
    if (error.status === 403) {
      return activeArticleSource.kind === 'api'
        ? '后端拒绝了这个来源（检查 CORS_ORIGIN 是否包含当前站点域名）'
        : 'Token 权限不足（需要 Contents 读写）或请求过于频繁';
    }
    if (error.status === 404) {
      return activeArticleSource.kind === 'api'
        ? '后端找不到这篇文章，可能已被删除'
        : '找不到仓库或分支，请确认 Token 勾选了本仓库';
    }
    if (error.status === 409) return '这个 Slug 已经存在，请换一个';
    if (error.status === 0) {
      // 两种通道的"连不上"完全是两回事：后端看端口/CORS，GitHub 通道看代理/DNS，
      // 所以各自用自己的文案（GitHub 那句在 lib/github.ts 里，带着具体域名）。
      return activeArticleSource.kind === 'api'
        ? '连不上后端接口（检查 VITE_API_BASE_URL 与 HTTPS/CORS）'
        : error.message;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return '请求失败，请稍后重试';
};

// 状态条要红字还是普通字：接口回来的错误文案里带这些词，就按错误显示。
const looksLikeError = (text: string) =>
  text.includes('无效') || text.includes('失败') || text.includes('不足') || text.includes('连不上');

const AdminPage = () => {
  const navigate = useNavigate();
  const [tokenInput, setTokenInput] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '');
  const [token, setToken] = useState(() => sessionStorage.getItem(TOKEN_KEY) ?? '');
  const [articles, setArticles] = useState<Article[]>([]);
  const [categoryList, setCategoryList] = useState<CategoryInput[] | null>(null);
  const [categorySha, setCategorySha] = useState('');
  const [categoryError, setCategoryError] = useState<string | null>(null);
  const [myself, setMyself] = useState<MyselfContent | null>(null);
  const [myselfSha, setMyselfSha] = useState('');
  const [myselfDraft, setMyselfDraft] = useState('');
  const [myselfError, setMyselfError] = useState<string | null>(null);
  const [adminMode, setAdminMode] = useState<'articles' | 'categories' | 'myself'>('articles');
  const [selected, setSelected] = useState<Article | undefined>();
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [editorError, setEditorError] = useState<string | null>(null);

  const clearAdminSession = useCallback((nextMessage = '已退出后台，当前会话 Token 已清除') => {
    sessionStorage.removeItem(TOKEN_KEY);
    setTokenInput('');
    setToken('');
    setArticles([]);
    setCategoryList(null);
    setCategorySha('');
    setCategoryError(null);
    setMyself(null);
    setMyselfSha('');
    setMyselfDraft('');
    setMyselfError(null);
    setSelected(undefined);
    setEditorError(null);
    setMessage(nextMessage);
  }, []);

  const loadArticles = useCallback(async (activeToken: string) => {
    if (!activeToken) return;
    setLoading(true);
    setMessage(null);
    try {
      setArticles(await activeArticleSource.list(activeToken));
    } catch (error) {
      if (error instanceof ArticleApiError && (error.status === 401 || error.status === 403)) {
        clearAdminSession('Token 已失效或权限不足，已清除当前会话。');
        return;
      }
      setMessage(toMessage(error));
    } finally {
      setLoading(false);
    }
  }, [clearAdminSession]);

  // 读仓库里"正在生效"的栏目表：栏目列表以它为准，构建期那份只是站点渲染用的快照。
  const loadCategories = useCallback(async (activeToken: string) => {
    if (activeArticleSource.kind !== 'github') return;
    try {
      const snapshot = await categoryPublisher.load(activeToken);
      setCategoryList(snapshot.categories);
      setCategorySha(snapshot.sha);
      setCategoryError(null);
    } catch (error) {
      setCategoryList(null);
      setCategorySha('');
      setCategoryError(
        error instanceof ArticleApiError && (error.status === 401 || error.status === 403)
          ? toMessage(error)
          : error instanceof Error ? error.message : '栏目表读取失败',
      );
    }
  }, []);

  // 读仓库里"正在生效"的个人简介配置（神秘力量那段文案），后台的输入框以它为准。
  // keepDraft：并发冲突后重新读 sha 时用，别把用户刚打的字冲掉。
  const loadMyself = useCallback(async (activeToken: string, keepDraft = false) => {
    if (activeArticleSource.kind !== 'github') return;
    try {
      const snapshot = await myselfPublisher.load(activeToken);
      setMyself(snapshot.content);
      setMyselfSha(snapshot.sha);
      if (!keepDraft) setMyselfDraft(snapshot.content.mystic);
      setMyselfError(null);
    } catch (error) {
      setMyself(null);
      setMyselfSha('');
      setMyselfError(
        error instanceof ArticleApiError && (error.status === 401 || error.status === 403)
          ? toMessage(error)
          : error instanceof Error ? error.message : '个人简介配置读取失败',
      );
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    const timer = window.setTimeout(() => {
      void loadArticles(token);
      void loadCategories(token);
      void loadMyself(token);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadArticles, loadCategories, loadMyself, token]);

  const handleTokenSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nextToken = tokenInput.trim();
    if (!nextToken) {
      setMessage(activeArticleSource.kind === 'api' ? '请输入后端管理令牌' : '请输入 GitHub Token');
      return;
    }
    sessionStorage.setItem(TOKEN_KEY, nextToken);
    setToken(nextToken);
    setMessage(null);
  };

  const handleSave = async (input: ArticleWriteInput) => {
    if (!token) return;
    const editing = Boolean(selected);
    setBusy(true);
    setEditorError(null);
    try {
      await activeArticleSource.save(token, input, selected);
      setSelected(undefined);
      await loadArticles(token);
      if (editing) {
        setMessage('已更新');
      } else if (activeArticleSource.supportsDraft) {
        setMessage('已保存为草稿，点「发布」后才会出现在公开接口里');
      } else {
        setMessage('已提交，约 1 分钟后自动上线');
      }
    } catch (error) {
      setEditorError(toMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (article: Article) => {
    if (!token || !window.confirm(`确认删除“${article.title}”吗？`)) return;
    setBusy(true);
    setMessage(null);
    try {
      await activeArticleSource.remove(token, article);
      if (selected?.slug === article.slug) setSelected(undefined);
      await loadArticles(token);
      setMessage(activeArticleSource.kind === 'api' ? '已删除' : '已提交删除，约 1 分钟后自动下线');
    } catch (error) {
      setMessage(toMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleSetPublished = async (article: Article, published: boolean) => {
    if (!token || !activeArticleSource.setPublished) return;
    setBusy(true);
    setMessage(null);
    try {
      await activeArticleSource.setPublished(token, article, published);
      await loadArticles(token);
      setMessage(published ? '已发布，公开接口现在能读到它' : '已下架为草稿，公开接口不再返回它');
    } catch (error) {
      setMessage(toMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveMyself = async () => {
    if (!token || !myself) return;
    const text = myselfDraft.trim();
    if (!text) {
      setMyselfError('「神秘力量」文案不能为空');
      return;
    }
    setBusy(true);
    setMessage(null);
    setMyselfError(null);
    try {
      // sha 用读取那一刻的：仓库被别人改过时 GitHub 会回 409，这里认出冲突后读回最新 sha 让用户重试。
      await myselfPublisher.save(token, { mystic: text }, myselfSha, '更新个人简介：神秘力量文案');
      await loadMyself(token);
      setMessage('已提交，约 1 分钟后个人简介页生效');
    } catch (error) {
      if (isProfileConflict(error)) {
        await loadMyself(token, true);
        setMyselfError('仓库里的配置已经被改过（另一个窗口/标签页？），已读回最新版本，确认后再点一次保存；你刚打的字还在。');
      } else {
        setMyselfError(toMessage(error));
      }
    } finally {
      setBusy(false);
    }
  };

  const categories = [...new Set(articles.map((article) => article.category))].sort((a, b) => a.localeCompare(b, 'zh-CN'));
  const myselfDirty = Boolean(myself) && myselfDraft.trim() !== myself?.mystic;
  const myselfBlocked = busy || !myselfDraft.trim() || !myselfDirty;

  return (
    <section className="admin-page">
      <div className="admin-shell">
        <header className="admin-panel admin-hero">
          <div>
            <p className="admin-kicker">content studio</p>
            <h1 className="admin-title">📝 内容小后台</h1>
            <p className="admin-hint">{activeArticleSource.panelHint}</p>
            {/* 本地 dev 读的是磁盘上的 Markdown，后台写的是 GitHub 仓库：不同步这件事必须说出来，
                否则在后台删掉内容后本机页面照旧显示，看起来就像"删不掉"。 */}
            {import.meta.env.DEV && activeArticleSource.kind === 'github' && (
              <p className="admin-hint admin-hint--dev">
                本机 dev 页面读的是本地 Markdown，后台写的是仓库：在这里新建或删除内容后，本地要 git pull 才会跟着变（线上约 1 分钟后自动上线）。
              </p>
            )}
          </div>
          <div className="admin-actions">
            {token && (
              <span className="admin-badge">
                <span className="admin-badge__dot" aria-hidden="true" />
                已连接
              </span>
            )}
            {token && (
              <button type="button" className="admin-btn" onClick={() => clearAdminSession()}>
                退出后台
              </button>
            )}
            <button type="button" className="admin-btn" onClick={() => navigate('/')}>
              返回网站
            </button>
          </div>
        </header>

        {!token && (
          <form onSubmit={handleTokenSubmit} className="admin-panel admin-login">
            <label htmlFor="admin-token" className="admin-field admin-login__field">
              <span className="admin-label">{activeArticleSource.tokenLabel}</span>
              <input
                id="admin-token"
                type="password"
                className="admin-input"
                value={tokenInput}
                onChange={(event) => setTokenInput(event.target.value)}
              />
            </label>
            <button type="submit" className="admin-btn admin-btn--primary">
              连接后台
            </button>
          </form>
        )}

        {message && (
          <p role="alert" className={`admin-panel admin-note${looksLikeError(message) ? ' admin-note--error' : ''}`}>
            {message}
          </p>
        )}

        {token && (
          <div role="tablist" aria-label="内容管理" className="admin-tabs">
            {([
              ['articles', `📄 独立文章（${articles.length}）`],
              ['categories', `🗂 幕后栏目（${categoryList?.length ?? 0}）`],
              ['myself', '🔮 个人简介'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={adminMode === id}
                onClick={() => setAdminMode(id)}
                className="admin-tab"
              >
                {label}
              </button>
            ))}
          </div>
        )}

        {token && adminMode === 'categories' && (
          <div className="admin-panel">
            {activeArticleSource.kind === 'github' ? (
              categoryList ? (
                <CategoryManager
                  token={token}
                  categories={categoryList}
                  sha={categorySha}
                  articles={articles}
                  onChanged={() => loadCategories(token)}
                />
              ) : (
                <div className="admin-stack--start">
                  <p role="status" className="admin-status">
                    {categoryError ?? '正在读取仓库里的栏目表…'}
                  </p>
                  {categoryError && (
                    <button type="button" className="admin-btn admin-btn--sm" onClick={() => void loadCategories(token)}>
                      重新读取
                    </button>
                  )}
                </div>
              )
            ) : (
              <p role="status" className="admin-status">当前后端数据库只存文章；幕后栏目表放在仓库里，请用 GitHub 模式管理。</p>
            )}
          </div>
        )}

        {token && adminMode === 'myself' && (
          <div className="admin-panel">
            {activeArticleSource.kind !== 'github' ? (
              <p role="status" className="admin-status">当前后端数据库只存文章；个人简介配置放在仓库里，请用 GitHub 模式管理。</p>
            ) : myself ? (
              <div className="admin-stack--tight">
                <h2 className="admin-panel-title">🔮 神秘力量</h2>
                <p className="admin-hint">
                  这段文案显示在个人简介页（/myself）的「🔮 神秘力量」标题下面，存在仓库的
                  <code> src/content/myself.json</code> 里；保存后会提交到仓库，约 1 分钟后站点重新构建生效。
                </p>
                <textarea
                  className="admin-input"
                  value={myselfDraft}
                  onChange={(event) => setMyselfDraft(event.target.value)}
                  rows={3}
                  aria-label="神秘力量文案"
                />
                <div className="admin-actions">
                  <button
                    type="button"
                    className="admin-btn admin-btn--primary"
                    disabled={myselfBlocked}
                    onClick={() => void handleSaveMyself()}
                  >
                    {busy ? '提交中…' : '保存'}
                  </button>
                  <button
                    type="button"
                    className="admin-btn"
                    disabled={busy || !myselfDirty}
                    onClick={() => setMyselfDraft(myself.mystic)}
                  >
                    还原
                  </button>
                  <span className="admin-item__meta">当前仓库里的值：{myself.mystic}</span>
                </div>
                {myselfError && <p role="alert" className="admin-note admin-note--error">{myselfError}</p>}
              </div>
            ) : (
              <div className="admin-stack--start">
                <p role="status" className="admin-status">{myselfError ?? '正在读取仓库里的个人简介配置…'}</p>
                {myselfError && (
                  <button type="button" className="admin-btn admin-btn--sm" onClick={() => void loadMyself(token)}>
                    重新读取
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {token && adminMode === 'articles' && (
          <div className="admin-grid">
            <div className="admin-panel">
              <div className="admin-panel-head">
                <h2 className="admin-panel-title">文章列表</h2>
                <button
                  type="button"
                  className="admin-btn admin-btn--primary admin-btn--sm"
                  onClick={() => { setSelected(undefined); setEditorError(null); }}
                >
                  ＋ 新建文章
                </button>
              </div>
              {loading && <p role="status" className="admin-status">加载中…</p>}
              {!loading && articles.length === 0 && <p className="admin-empty">这里还没有文章哦～新建一篇就会出现在博客里。</p>}
              {articles.length > 0 && (
                <div className="admin-list">
                  {articles.map((article) => (
                    <div key={article.slug} className={`admin-item${selected?.slug === article.slug ? ' is-active' : ''}`}>
                      <button
                        type="button"
                        className="admin-item__open"
                        onClick={() => { setSelected(article); setEditorError(null); }}
                      >
                        <span className="admin-item__title">{article.title}</span>
                        <span className="admin-item__meta">{article.category} · {article.date}</span>
                      </button>
                      <div className="admin-item__actions">
                        {activeArticleSource.supportsDraft && (
                          <span className={`admin-chip${article.status === 'published' ? ' admin-chip--ok' : ''}`}>
                            {article.status === 'published' ? '已发布' : '草稿'}
                          </span>
                        )}
                        {activeArticleSource.setPublished && (
                          <button
                            type="button"
                            className="admin-chip admin-chip--ok"
                            disabled={busy}
                            onClick={() => void handleSetPublished(article, article.status !== 'published')}
                          >
                            {article.status === 'published' ? '下架' : '发布'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="admin-btn admin-btn--sm"
                          disabled={busy}
                          onClick={() => { setSelected(article); setEditorError(null); }}
                        >
                          ✏️ 编辑
                        </button>
                        <button
                          type="button"
                          className="admin-btn admin-btn--sm admin-btn--danger"
                          disabled={busy}
                          onClick={() => void handleDelete(article)}
                        >
                          🗑 删除
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="admin-panel">
              <div className="admin-panel-head">
                <h2 className="admin-panel-title">{selected ? '编辑文章' : '新建文章'}</h2>
              </div>
              <ArticleEditor
                key={selected?.slug ?? 'new'}
                initialArticle={selected}
                categories={categories}
                busy={busy}
                error={editorError}
                onSave={handleSave}
                onCancel={() => { setSelected(undefined); setEditorError(null); }}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default AdminPage;
