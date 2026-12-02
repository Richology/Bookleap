"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import styles from "./TextType.module.css";

type Props = { sentences: readonly string[]; startFilled: boolean };

export function TextType({ sentences, startFilled }: Props) {
  const [index, setIndex] = useState(0);
  const [count, setCount] = useState(startFilled ? sentences[0].length : 0);
  const [deleting, setDeleting] = useState(false);
  const [reduced, setReduced] = useState(false);
  const anchor = useRef<HTMLSpanElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const sentence = sentences[index % sentences.length];
  const finished = index === sentences.length * 2 - 1 && count === sentence.length;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (reduced || finished) return;
    const complete = count === sentence.length;
    const delay = deleting ? 50 : complete ? 2200 : 75;
    const timer = window.setTimeout(() => {
      if (deleting && count === 0) {
        setIndex(index + 1);
        setDeleting(false);
      } else if (deleting) {
        setCount(count - 1);
      } else if (complete) {
        setDeleting(true);
      } else {
        setCount(count + 1);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [count, deleting, finished, index, reduced, sentence]);

  useLayoutEffect(() => {
    const mark = anchor.current;
    const bar = cursor.current;
    if (!mark || !bar || reduced) return;
    const move = (glide: boolean) => {
      const y = mark.offsetTop;
      const sameLine = Number(gsap.getProperty(bar, "y")) === y;
      gsap.to(bar, { x: mark.offsetLeft, y, duration: glide && sameLine ? 0.1 : 0, overwrite: true });
    };
    move(true);
    const resize = () => move(false);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      gsap.killTweensOf(bar);
    };
  }, [count, index, reduced]);

  return (
    <span className={styles.type}>
      {sentences.map(text => <span aria-hidden="true" className={styles.sizer} key={text}>{text}</span>)}
      <span className={styles.content} aria-hidden="true">
        {Array.from(sentence.slice(0, count)).map((char, i) => (
          <span key={i} className={styles.char}>{char}</span>
        ))}
        <span ref={anchor} className={styles.anchor} />
      </span>
      {!finished && <span ref={cursor} aria-hidden="true" className={styles.cursor} data-paused={count === sentence.length && !deleting} />}
      <span aria-hidden="true" className={styles.static}>{sentences[sentences.length - 1]}</span>
    </span>
  );
}
