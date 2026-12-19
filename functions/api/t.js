import * as api from "../../api/t.js";
import { serve } from "../_lib/adapter.js";
export const onRequest = serve(api.default, api.config);
