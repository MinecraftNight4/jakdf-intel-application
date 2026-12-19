import * as api from "../../api/profile.js";
import { serve } from "../_lib/adapter.js";
export const onRequest = serve(api.default, api.config);
