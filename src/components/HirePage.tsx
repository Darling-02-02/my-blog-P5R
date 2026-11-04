// 「捞点吃的」：只有两个联系方式，没有表单、没有服务清单、没有说明文案。
// 想投喂或找本鱼干活的，看联系方式就够了。
import type { CSSProperties } from 'react';
import Header from './Header';
import ContentSection from './ContentSection';
import Footer from './Footer';

const WECHAT = 'Darling13356424916';
const EMAIL = '19503862693@163.com';

const cardStyle: CSSProperties = {
  // 只有两行联系方式，卡片不撑满整个主栏，否则下面一大片空白。
  maxWidth: '34rem',
  margin: '0 auto',
  padding: 'clamp(1.5rem, 5vw, 2.5rem)',
  background: 'var(--bg-card)',
  border: '1px solid var(--border-card)',
  borderRadius: 'var(--radius-card)',
};

const rowStyle: CSSProperties = {
  display: 'grid',
  gap: '0.35rem',
  padding: '1.1rem 0',
  borderTop: '1px solid var(--border-card)',
  marginTop: '0.5rem',
};

const labelStyle: CSSProperties = {
  color: 'var(--text-muted)',
  fontSize: '0.85rem',
};

const valueStyle: CSSProperties = {
  color: 'var(--text-heading)',
  fontSize: 'clamp(1.05rem, 3.4vw, 1.4rem)',
  fontWeight: 700,
  letterSpacing: '0.02em',
  wordBreak: 'break-all',
};

const HirePage = () => (
  <>
    <Header />
    <ContentSection standalone>
      <section style={cardStyle}>
        <h1
          style={{
            fontSize: 'clamp(2rem, 7vw, 2.75rem)',
            fontWeight: 700,
            color: 'var(--text-heading)',
            margin: 0,
          }}
        >
          捞点吃的
        </h1>

        <div style={{ ...rowStyle, marginTop: '1.5rem' }}>
          <span style={labelStyle}>微信</span>
          <span style={valueStyle}>{WECHAT}</span>
        </div>

        <div style={rowStyle}>
          <span style={labelStyle}>邮箱</span>
          <a
            href={`mailto:${EMAIL}`}
            style={{
              ...valueStyle,
              textDecoration: 'underline',
              textDecorationColor: 'var(--border-card)',
            }}
          >
            {EMAIL}
          </a>
        </div>
      </section>
    </ContentSection>
    <Footer />
  </>
);

export default HirePage;
