import { useCallback, useEffect, useRef, useState } from 'react';
import { deletePost, likePost, PAGE, readPosts, reportPost } from '../../adapters/club';
import { agoText, postFacts, setsText } from '../../domain/club';
import { ask } from '../ask';
import { Icon } from '../Icon';
import { OptionsSheet } from '../OptionsSheet';
import { Avatar } from './Avatar';

const REASONS = [
  { id: 'ofensivo', title: 'Es ofensivo o acosa', text: 'Insultos, amenazas, odio o contenido sexual' },
  { id: 'spam', title: 'Es publicidad o un engaño', text: 'Vende algo o intenta estafar' },
  { id: 'otro', title: 'Es otra cosa', text: 'No debería estar aquí' },
];

export function Exercises({ list }) {
  return <ul className="post-list">{list.map((ex, i) => <li key={i}><b>{ex.name}</b><span>{setsText(ex)}</span></li>)}</ul>;
}

function Post({ post, onLike, onOptions }) {
  const [open, setOpen] = useState(false);
  const { name, mine, title, note, exercises, likes, liked, likers } = post;
  return (
    <article className="home-card post">
      <div className="person">
        <Avatar name={name} /><span><b>{mine ? 'Tú' : name}</b><small>{agoText(post.at)}{mine && ' · lo ven tus amigos'}</small></span>
        <button className="round-btn clear" aria-label={`Opciones de ${title}`} onClick={onOptions}><Icon name="more" /></button>
      </div>
      <h2>{title}</h2>
      <p className="club-text">{postFacts(post)}</p>
      {note && <p className="post-note">{note}</p>}
      {open && <Exercises list={exercises} />}
      <div className="post-actions">
        {!mine && <button className={`pill-btn like ${liked ? 'on' : ''}`} aria-label={`Me gusta, ${likes}`} aria-pressed={liked} onClick={onLike}><Icon name="like" size={20} />{likes}</button>}
        {mine && likes > 0 && <p className="post-likers">Le gusta a {new Intl.ListFormat('es').format(likers)}</p>}
        {exercises.length > 0 && <button className="pill-btn" aria-label={`${open ? 'Ocultar' : 'Ver'} ejercicios de ${title}`} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Ocultar' : 'Ver ejercicios'}</button>}
      </div>
    </article>
  );
}

/** Lo publicado: de todos o, con `friend`, solo de ese amigo. `empty`: qué sale si no hay nada. `onLoad`: se ha vuelto a leer. */
export function Posts({ friend, empty, onLoad, showToast }) {
  const [posts, setPosts] = useState(null);
  const [more, setMore] = useState(false);
  const [offline, setOffline] = useState(false);
  const [sheet, setSheet] = useState(null); // { post, report? }
  const busy = useRef(false);
  const paged = useRef(false); // ha pedido lo antiguo: recargar lo escondería

  const load = useCallback(async () => {
    setOffline(false);
    onLoad?.();
    try {
      const list = await readPosts({ friend });
      setPosts(list);
      setMore(list.length === PAGE);
    } catch { setOffline(true); }
  }, [friend, onLoad]);
  useEffect(() => {
    load();
    const onVisible = () => { if (document.visibilityState === 'visible' && !paged.current) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [load]);

  const act = async (action) => {
    if (busy.current) return;
    busy.current = true;
    try { await action(); } catch { showToast('Sin conexión: no se ha hecho'); }
    busy.current = false;
  };
  const drop = (post, done) => { setPosts(list => list.filter(p => p.id !== post.id)); setSheet(null); showToast(done); };
  const like = (post) => act(async () => {
    const on = !post.liked;
    if (!await likePost(post.id, on)) { drop(post, 'Ya no está publicado'); return; }
    setPosts(list => list.map(p => (p.id === post.id ? { ...p, liked: on, likes: p.likes + (on ? 1 : -1) } : p)));
  });
  const older = () => act(async () => {
    const list = await readPosts({ friend, before: posts[posts.length - 1].at });
    paged.current = true;
    setPosts([...posts, ...list]);
    setMore(list.length === PAGE);
  });
  const remove = async (post) => {
    if (await ask({ title: '¿Borrar la publicación?', text: 'Tu entreno no se toca.', yes: 'Borrar' })) act(async () => { await deletePost(post.id); drop(post, 'Publicación borrada'); });
  };

  if (!posts) {
    return offline
      ? <div className="club-empty"><p>Sin conexión: no se ven las novedades.</p><button className="big-btn" onClick={load}>Reintentar</button></div>
      : <p className="day-note">Cargando…</p>;
  }
  if (!posts.length) return empty;
  return (
    <>
      {posts.map(p => <Post key={p.id} post={p} onLike={() => like(p)} onOptions={() => setSheet({ post: p })} />)}
      {more && <button className="big-btn soft" onClick={older}>Ver más</button>}
      {sheet && (
        <OptionsSheet
          title={sheet.report ? '¿Qué le pasa?' : sheet.post.title} onClose={() => setSheet(null)}
          options={sheet.report
            ? REASONS.map(r => ({ title: r.title, text: r.text, onClick: () => act(async () => { await reportPost(sheet.post.id, r.id); drop(sheet.post, 'Denuncia enviada. Ya no te saldrá'); }) }))
            : [sheet.post.mine
              ? { title: 'Borrar la publicación', text: 'Tu entreno no se toca.', danger: true, onClick: () => remove(sheet.post) }
              : { title: 'Denunciar', text: 'La revisa quien lleva la app. No se le dice quién ha sido.', danger: true, onClick: () => setSheet({ ...sheet, report: true }) }]}
        />
      )}
    </>
  );
}
