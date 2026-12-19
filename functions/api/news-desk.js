import * as api from "../../api/news-desk.js";
import { serve } from "../_lib/adapter.js";
export const onRequest = serve(api.default, api.config);
