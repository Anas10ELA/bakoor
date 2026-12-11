import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from "./icons";
import { isEnglish } from "./lang";

// Icons that point along the reading direction (letter S): "forward" points
// left in Arabic and right in English; "back" the other way.
export const ArrowForward = (props) => (isEnglish() ? <ArrowRight {...props} /> : <ArrowLeft {...props} />);
export const ArrowBack = (props) => (isEnglish() ? <ArrowLeft {...props} /> : <ArrowRight {...props} />);
export const ChevronForward = (props) => (isEnglish() ? <ChevronRight {...props} /> : <ChevronLeft {...props} />);
export const ChevronBack = (props) => (isEnglish() ? <ChevronLeft {...props} /> : <ChevronRight {...props} />);
