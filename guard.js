/* 다른 페이지가 끼워 넣어 열면 비우고 멈춘다(meta CSP는 frame-ancestors 를 지원하지 않음) */
if (window.top !== window.self) { document.documentElement.textContent = ""; throw new Error("framed"); }
