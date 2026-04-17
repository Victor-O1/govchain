'use client';
import { useEffect, useRef, useState, useCallback } from 'react';

const EVENTS = ['TENDER_PUBLISHED','BID_SUBMITTED','CONTRACT_AWARDED','BID_STATUS_UPDATE','TENDER_AWARDED','WORK_BUCKET_CREATED','FUND_DECISION','FUND_DECISION_PUBLIC','BLOCK_MINED'];

export function useSocket(role, userId) {
  const sockRef  = useRef(null);
  const pollRef  = useRef(null);
  const lastRef  = useRef(Date.now());
  const [connected, setC] = useState(false);
  const [events,    setE] = useState([]);
  const [mode,      setM] = useState('connecting');

  const push = useCallback((type, data) => {
    setE(p => [{ type, data, time: new Date().toLocaleTimeString('en-IN',{hour12:false}) }, ...p].slice(0,30));
  }, []);

  useEffect(() => {
    if (!role) return;
    let sock = null;

    function startPoll() {
      if (pollRef.current) return;
      setC(true); setM('polling');
      pollRef.current = setInterval(async () => {
        try {
          const r = await fetch(`/api/events?since=${lastRef.current}`);
          const d = await r.json();
          if (d.events?.length) d.events.forEach(e => push(e.type, e.data));
          lastRef.current = d.serverTime || Date.now();
          setC(true);
        } catch { setC(false); }
      }, 2500);
    }

    async function trySocket() {
      try {
        const { io } = await import('socket.io-client');
        sock = io('/', { transports:['websocket','polling'], timeout:4000, reconnectionAttempts:2 });
        sockRef.current = sock;
        sock.on('connect', () => { setC(true); setM('socket'); sock.emit('JOIN_ROOM',{ role, userId }); if (pollRef.current) { clearInterval(pollRef.current); pollRef.current=null; } });
        sock.on('connect_error', () => startPoll());
        sock.on('disconnect',    () => { setC(false); startPoll(); });
        EVENTS.forEach(ev => sock.on(ev, data => push(ev, data)));
      } catch { startPoll(); }
    }

    trySocket();
    return () => { if (sock) sock.disconnect(); if (pollRef.current) clearInterval(pollRef.current); };
  }, [role, userId, push]);

  return { socket:sockRef.current, connected, events, mode };
}
