/* 다른 페이지가 끼워 넣어 열면 비우고 멈춘다(meta CSP는 frame-ancestors 를 지원하지 않음) */
if (window.top !== window.self) { document.documentElement.textContent = ""; throw new Error("framed"); }
/* 화면 코드를 불러오지 못하면 빈 화면 대신 알린다 */
setTimeout(() => { const m = document.querySelector("#gateMsg"); if (!window.officeReady && m) m.textContent = "확인 필요: 화면 코드를 불러오지 못했습니다. 새로고침해 주세요."; }, 12000);
