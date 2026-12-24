import {useRef} from 'react';
import {useScrollGrab} from './useScrollGrab';
export function useDragToScroll(axis='y'){
 const ref=useRef(null);
 const grab=useScrollGrab({axis,allowButtons:true});
 return {ref,dragProps:{ref,...grab}};
}