import { expect, test } from "bun:test";
import { feedbackHref } from "./src/feedback-link";
test('feedback navigation carries exact displayed app version and selected conversation route, without page content',()=>{
 const url=new URL(feedbackHref({module:'mind',id:'main'},{moduleId:'chat-id',hash:'a'.repeat(40)},new URL('/p/chat/main?conversation=second','http://localhost')),'http://localhost');
 expect(url.pathname).toBe('/p/mind/main');expect(url.searchParams.get('feedbackApp')).toBe('chat-id');expect(url.searchParams.get('feedbackVersion')).toBe('a'.repeat(40));expect(url.searchParams.get('feedbackPage')).toBe('/p/chat/main?conversation=second');
 const system=new URL(feedbackHref({module:'mind',id:'main'},null,new URL('/apps','http://localhost')),'http://localhost');expect([...system.searchParams.keys()]).toEqual(['report','feedbackPage']);
});
